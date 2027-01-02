import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { PROJECT_STATUS, type ProjectStatus } from '@shared/domain'
import type {
  ProjectCounts,
  ProjectDetail,
  ProjectItem,
  ProjectRecord,
  ProjectSummary,
  TaskRecord
} from '@shared/types'
import type { CreateProjectInput, UpdateProjectInput } from '@shared/schemas'
import type { AppDatabase } from '../db/client'
import { projects, tasks } from '../db/schema'
import { DomainError, projectNotFound } from './errors'

/** Projects with one status, soonest due date first, then oldest. */
export async function listProjects(
  db: AppDatabase,
  status: ProjectStatus
): Promise<ProjectSummary[]> {
  const rows = await db
    .select()
    .from(projects)
    .where(eq(projects.status, status))
    .orderBy(
      sql`${projects.dueDate} IS NULL`,
      asc(projects.dueDate),
      asc(projects.createdAt),
      asc(projects.id)
    )
    .all()
  if (rows.length === 0) return []

  const projectIds = rows.map((project) => project.id)

  // "2 de 7" counts pasos and subtasks: an estadio is a group, not something to do.
  const counts = await db
    .select({
      projectId: tasks.projectId,
      total: count(),
      done: count(tasks.doneAt)
    })
    .from(tasks)
    .where(and(inArray(tasks.projectId, projectIds), eq(tasks.kind, 'paso')))
    .groupBy(tasks.projectId)
    .all()
  const countsByProject = new Map(counts.map((row) => [row.projectId, row]))

  const pending = await db
    .select()
    .from(tasks)
    .where(and(inArray(tasks.projectId, projectIds), isNull(tasks.doneAt)))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .all()
  const pendingByProject = new Map<number, TaskRecord[]>()
  for (const task of pending) {
    if (task.projectId === null) continue
    const list = pendingByProject.get(task.projectId) ?? []
    list.push(task)
    pendingByProject.set(task.projectId, list)
  }

  return rows.map((project) => {
    const next = findNextAction(pendingByProject.get(project.id) ?? [])
    const nextAction = next ? { id: next.id, title: next.title } : null
    const projectCounts = countsByProject.get(project.id)
    return {
      ...project,
      nextAction,
      doneTaskCount: projectCounts?.done ?? 0,
      totalTaskCount: projectCounts?.total ?? 0,
      missingNextAction: project.status === 'activo' && nextAction === null
    }
  })
}

/**
 * Rule R3 with estadios (R10): walk the pending top-level tasks in order; a paso is the next
 * action, an estadio is entered and its first pending subtask is. An estadio without
 * pending subtasks is skipped (the detail warns about it). `pending` must be sorted by
 * position and may mix levels.
 */
export function findNextAction<T extends Pick<TaskRecord, 'id' | 'kind' | 'parentId'>>(
  pending: T[]
): T | null {
  for (const task of pending) {
    if (task.parentId !== null) continue
    if (task.kind === 'paso') return task
    const firstSubtask = pending.find((subtask) => subtask.parentId === task.id)
    if (firstSubtask) return firstSubtask
  }
  return null
}

export async function getProjectDetail(db: AppDatabase, projectId: number): Promise<ProjectDetail> {
  const project = await findProject(db, projectId)

  const pending = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), isNull(tasks.doneAt)))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .all()
  const done = await db
    .select()
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), isNotNull(tasks.doneAt)))
    .orderBy(desc(tasks.doneAt), desc(tasks.id))
    .all()

  // Subtasks of each estadio: pending ones in order, then done ones, latest first.
  const subtasksByStage = new Map<number, TaskRecord[]>()
  for (const task of [...pending, ...done]) {
    if (task.parentId === null) continue
    const list = subtasksByStage.get(task.parentId) ?? []
    list.push(task)
    subtasksByStage.set(task.parentId, list)
  }
  const withSubtasks = (task: TaskRecord): ProjectItem => ({
    ...task,
    subtasks: subtasksByStage.get(task.id) ?? []
  })

  return {
    project,
    pendingTasks: pending.filter((task) => task.parentId === null).map(withSubtasks),
    doneTasks: done.filter((task) => task.parentId === null).map(withSubtasks),
    nextActionId: findNextAction(pending)?.id ?? null
  }
}

export async function createProject(
  db: AppDatabase,
  input: CreateProjectInput
): Promise<ProjectRecord> {
  return await db
    .insert(projects)
    .values({
      type: input.type,
      name: input.name,
      ongoing: input.ongoing ?? false,
      purpose: input.purpose && input.purpose.length > 0 ? input.purpose : null
    })
    .returning()
    .get()
}

export async function updateProject(
  db: AppDatabase,
  projectId: number,
  changes: UpdateProjectInput
): Promise<ProjectRecord> {
  return await db.transaction(async (tx) => {
    const project = await findProject(tx, projectId)
    const clearsPurpose =
      changes.purpose !== undefined && (changes.purpose === null || changes.purpose === '')
    if (project.type === 'estudio' && clearsPurpose) {
      throw new DomainError('PURPOSE_REQUIRED', 'En estudio, escribí para qué')
    }
    if (project.ongoing && changes.dueDate) {
      throw new DomainError('ONGOING_HAS_NO_DATE', 'Un proyecto continuo no lleva fecha de cierre')
    }
    if (Object.keys(changes).length === 0) return project

    return await tx
      .update(projects)
      .set({ ...changes, purpose: clearsPurpose ? null : changes.purpose })
      .where(eq(projects.id, projectId))
      .returning()
      .get()
  })
}

/** Rule R5: projects are paused, resumed or finished; their tasks stay. */
export async function setProjectStatus(
  db: AppDatabase,
  projectId: number,
  status: ProjectStatus
): Promise<ProjectRecord> {
  const updated = await db
    .update(projects)
    .set({ status })
    .where(eq(projects.id, projectId))
    .returning()
    .get()
  if (!updated) throw projectNotFound(projectId)
  return updated
}

/** Rule R9: an ongoing project has no end, so becoming one clears its due date. Tasks stay. */
export async function setProjectOngoing(
  db: AppDatabase,
  projectId: number,
  ongoing: boolean
): Promise<ProjectRecord> {
  const updated = await db
    .update(projects)
    .set(ongoing ? { ongoing, dueDate: null } : { ongoing })
    .where(eq(projects.id, projectId))
    .returning()
    .get()
  if (!updated) throw projectNotFound(projectId)
  return updated
}

/** What deleting would take with it, for the confirmation: "Se borran también 7 tareas". */
export async function getProjectDeletionSummary(
  db: AppDatabase,
  projectId: number
): Promise<{ taskCount: number }> {
  await findProject(db, projectId)
  const row = await db
    .select({ taskCount: count() })
    .from(tasks)
    .where(eq(tasks.projectId, projectId))
    .get()
  return { taskCount: row?.taskCount ?? 0 }
}

/** Rule R5: deleting removes the project and all its tasks (FK cascade). Confirmed in the UI. */
export async function deleteProject(
  db: AppDatabase,
  projectId: number
): Promise<{ deletedTaskCount: number }> {
  return await db.transaction(async (tx) => {
    const { taskCount } = await getProjectDeletionSummary(tx, projectId)
    await tx.delete(projects).where(eq(projects.id, projectId)).run()
    return { deletedTaskCount: taskCount }
  })
}

/** How many projects there are in each status; all zero means first use. */
export async function countProjects(db: AppDatabase): Promise<ProjectCounts> {
  const rows = await db
    .select({ status: projects.status, total: count() })
    .from(projects)
    .groupBy(projects.status)
    .all()
  const counts = Object.fromEntries(PROJECT_STATUS.map((status) => [status, 0])) as ProjectCounts
  for (const row of rows) counts[row.status] = row.total
  return counts
}

async function findProject(db: AppDatabase, projectId: number): Promise<ProjectRecord> {
  const project = await db.select().from(projects).where(eq(projects.id, projectId)).get()
  if (!project) throw projectNotFound(projectId)
  return project
}
