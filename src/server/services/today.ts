import { and, asc, eq, inArray, isNotNull, isNull, lt, lte, or } from 'drizzle-orm'
import { MAX_TOP_TASKS_PER_DAY } from '@shared/domain'
import { addDays } from '@shared/dates'
import type { DayLoad, DueSoonItem, TaskProject, TodayTask, TodayView } from '@shared/types'
import { alias } from 'drizzle-orm/sqlite-core'
import type { AppDatabase } from '../db/client'
import { projects, settings, tasks } from '../db/schema'
import { listProjects } from './projects'

const DUE_SOON_DAYS = 7

/** Everything the Hoy screen shows for one day. */
export async function getToday(db: AppDatabase, day: string): Promise<TodayView> {
  const [plannedRows, leftoverRows, capacity, dueSoon, activeProjects] = await Promise.all([
    selectTasksWithProject(db)
      .where(eq(tasks.plannedFor, day))
      .orderBy(asc(tasks.createdAt), asc(tasks.id))
      .all(),
    // Rule R8: planned for an earlier day and not done. They wait; nothing moves them.
    selectTasksWithProject(db)
      .where(and(lt(tasks.plannedFor, day), isNull(tasks.doneAt)))
      .orderBy(asc(tasks.plannedFor), asc(tasks.id))
      .all(),
    readCapacity(db),
    listDueSoon(db, day),
    listProjects(db, 'activo')
  ])
  const plannedToday = plannedRows.map(toTodayTask)

  return {
    day,
    load: computeLoad(plannedToday, capacity),
    top: plannedToday.filter((task) => task.isTop).slice(0, MAX_TOP_TASKS_PER_DAY),
    others: plannedToday.filter((task) => !task.isTop),
    leftover: leftoverRows.map(toTodayTask),
    dueSoon,
    missingNextAction: activeProjects
      .filter((project) => project.missingNextAction)
      .map(({ id, name, type }) => ({ id, name, type }))
  }
}

/**
 * "Elegir tareas": the next action (R3) of each active project, plus loose pending tasks,
 * that are not planned for this day yet.
 */
export async function listTodayCandidates(db: AppDatabase, day: string): Promise<TodayTask[]> {
  const fromProjects = (await listProjects(db, 'activo')).flatMap((project) =>
    project.nextAction ? [project.nextAction.id] : []
  )
  // Next actions planned for another day are offered too: choosing one moves it to today.
  const nextActions =
    fromProjects.length === 0
      ? []
      : (await selectTasksWithProject(db).where(inArray(tasks.id, fromProjects)).all())
          .map(toTodayTask)
          .filter((task) => task.plannedFor !== day)

  const looseRows = await selectTasksWithProject(db)
    .where(and(isNull(tasks.projectId), isNull(tasks.doneAt)))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .all()
  const loose = looseRows.map(toTodayTask).filter((task) => task.plannedFor !== day)

  // Keep the order of the projects list (soonest due first).
  const order = new Map(fromProjects.map((id, index) => [id, index]))
  nextActions.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0))
  return [...nextActions, ...loose]
}

function computeLoad(planned: TodayTask[], capacityMinutes: number): DayLoad {
  const byGroup = { trabajo: 0, estudio: 0, otras: 0 }
  let unestimatedCount = 0
  for (const task of planned) {
    if (task.estimatedMinutes === null) {
      unestimatedCount++
      continue
    }
    const type = task.project?.type
    const group = type === 'trabajo' || type === 'estudio' ? type : 'otras'
    byGroup[group] += task.estimatedMinutes
  }
  const plannedMinutes = byGroup.trabajo + byGroup.estudio + byGroup.otras
  return {
    capacityMinutes,
    plannedMinutes,
    byGroup,
    unestimatedCount,
    overMinutes: Math.max(0, plannedMinutes - capacityMinutes)
  }
}

async function listDueSoon(db: AppDatabase, day: string): Promise<DueSoonItem[]> {
  const limit = addDays(day, DUE_SOON_DAYS)

  const dueTasks = await db
    .select({
      id: tasks.id,
      title: tasks.title,
      dueDate: tasks.dueDate,
      projectId: tasks.projectId
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .where(
      and(
        isNull(tasks.doneAt),
        isNotNull(tasks.dueDate),
        lte(tasks.dueDate, limit),
        // Tasks of paused or finished projects are not urgent today.
        or(isNull(tasks.projectId), eq(projects.status, 'activo'))
      )
    )
    .all()

  const dueProjects = await db
    .select({ id: projects.id, title: projects.name, dueDate: projects.dueDate })
    .from(projects)
    .where(
      and(eq(projects.status, 'activo'), isNotNull(projects.dueDate), lte(projects.dueDate, limit))
    )
    .all()

  const items: DueSoonItem[] = [
    ...dueTasks.map((task) => ({
      kind: 'task' as const,
      id: task.id,
      title: task.title,
      dueDate: task.dueDate as string,
      projectId: task.projectId
    })),
    ...dueProjects.map((project) => ({
      kind: 'project' as const,
      id: project.id,
      title: project.title,
      dueDate: project.dueDate as string,
      projectId: project.id
    }))
  ]
  return items.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title))
}

async function readCapacity(db: AppDatabase): Promise<number> {
  const row = await db.select({ minutes: settings.dailyCapacityMinutes }).from(settings).get()
  if (!row) throw new Error('Settings row is missing; openDatabase should have created it')
  return row.minutes
}

// The estadio of a subtask, shown next to the project ("Landing › Diseñar Hero").
const stages = alias(tasks, 'stage')

// Drizzle's dynamic select type is a long generic; inferring it keeps the row type exact.
// eslint-disable-next-line @typescript-eslint/explicit-function-return-type
function selectTasksWithProject(db: AppDatabase) {
  return db
    .select({
      task: tasks,
      projectId: projects.id,
      projectName: projects.name,
      projectType: projects.type,
      stageId: stages.id,
      stageTitle: stages.title
    })
    .from(tasks)
    .leftJoin(projects, eq(tasks.projectId, projects.id))
    .leftJoin(stages, eq(tasks.parentId, stages.id))
    .$dynamic()
}

type TaskWithProjectRow = {
  task: typeof tasks.$inferSelect
  projectId: number | null
  projectName: string | null
  projectType: TaskProject['type'] | null
  stageId: number | null
  stageTitle: string | null
}

function toTodayTask(row: TaskWithProjectRow): TodayTask {
  const project =
    row.projectId !== null && row.projectName !== null && row.projectType !== null
      ? { id: row.projectId, name: row.projectName, type: row.projectType }
      : null
  const stage =
    row.stageId !== null && row.stageTitle !== null
      ? { id: row.stageId, title: row.stageTitle }
      : null
  return { ...row.task, project, stage }
}
