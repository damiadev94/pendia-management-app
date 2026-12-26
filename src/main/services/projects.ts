import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm'
import { PROJECT_STATUS, type ProjectStatus } from '@shared/domain'
import type {
  NextAction,
  ProjectCounts,
  ProjectDetail,
  ProjectRecord,
  ProjectSummary
} from '@shared/types'
import type { CreateProjectInput, UpdateProjectInput } from '@shared/schemas'
import type { AppDatabase, DatabaseExecutor } from '../db/client'
import { projects, tasks } from '../db/schema'
import { DomainError, projectNotFound } from './errors'

/** Projects with one status, soonest due date first, then oldest. */
export function listProjects(db: AppDatabase, status: ProjectStatus): ProjectSummary[] {
  const rows = db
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

  const counts = db
    .select({
      projectId: tasks.projectId,
      total: count(),
      done: count(tasks.doneAt)
    })
    .from(tasks)
    .where(inArray(tasks.projectId, projectIds))
    .groupBy(tasks.projectId)
    .all()
  const countsByProject = new Map(counts.map((row) => [row.projectId, row]))

  const pending = db
    .select({ id: tasks.id, title: tasks.title, projectId: tasks.projectId })
    .from(tasks)
    .where(and(inArray(tasks.projectId, projectIds), isNull(tasks.doneAt)))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .all()
  const nextActionByProject = new Map<number, NextAction>()
  for (const task of pending) {
    if (task.projectId !== null && !nextActionByProject.has(task.projectId)) {
      nextActionByProject.set(task.projectId, { id: task.id, title: task.title })
    }
  }

  return rows.map((project) => {
    const nextAction = nextActionByProject.get(project.id) ?? null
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

export function getProjectDetail(db: AppDatabase, projectId: number): ProjectDetail {
  const project = findProject(db, projectId)

  const pendingTasks = db
    .select()
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), isNull(tasks.doneAt)))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .all()
  const doneTasks = db
    .select()
    .from(tasks)
    .where(and(eq(tasks.projectId, projectId), isNotNull(tasks.doneAt)))
    .orderBy(desc(tasks.doneAt), desc(tasks.id))
    .all()

  return { project, pendingTasks, doneTasks, nextActionId: pendingTasks[0]?.id ?? null }
}

export function createProject(db: AppDatabase, input: CreateProjectInput): ProjectRecord {
  return db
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

export function updateProject(
  db: AppDatabase,
  projectId: number,
  changes: UpdateProjectInput
): ProjectRecord {
  return db.transaction((tx) => {
    const project = findProject(tx, projectId)
    const clearsPurpose =
      changes.purpose !== undefined && (changes.purpose === null || changes.purpose === '')
    if (project.type === 'estudio' && clearsPurpose) {
      throw new DomainError('PURPOSE_REQUIRED', 'En estudio, escribí para qué')
    }
    if (project.ongoing && changes.dueDate) {
      throw new DomainError('ONGOING_HAS_NO_DATE', 'Un proyecto continuo no lleva fecha de cierre')
    }
    if (Object.keys(changes).length === 0) return project

    return tx
      .update(projects)
      .set({ ...changes, purpose: clearsPurpose ? null : changes.purpose })
      .where(eq(projects.id, projectId))
      .returning()
      .get()
  })
}

/** Rule R5: projects are paused, resumed or finished; their tasks stay. */
export function setProjectStatus(
  db: AppDatabase,
  projectId: number,
  status: ProjectStatus
): ProjectRecord {
  const updated = db
    .update(projects)
    .set({ status })
    .where(eq(projects.id, projectId))
    .returning()
    .get()
  if (!updated) throw projectNotFound(projectId)
  return updated
}

/** Rule R9: an ongoing project has no end, so becoming one clears its due date. Tasks stay. */
export function setProjectOngoing(
  db: AppDatabase,
  projectId: number,
  ongoing: boolean
): ProjectRecord {
  const updated = db
    .update(projects)
    .set(ongoing ? { ongoing, dueDate: null } : { ongoing })
    .where(eq(projects.id, projectId))
    .returning()
    .get()
  if (!updated) throw projectNotFound(projectId)
  return updated
}

/** What deleting would take with it, for the confirmation: "Se borran también 7 tareas". */
export function getProjectDeletionSummary(
  db: DatabaseExecutor,
  projectId: number
): { taskCount: number } {
  findProject(db, projectId)
  const row = db
    .select({ taskCount: count() })
    .from(tasks)
    .where(eq(tasks.projectId, projectId))
    .get()
  return { taskCount: row?.taskCount ?? 0 }
}

/** Rule R5: deleting removes the project and all its tasks (FK cascade). Confirmed in the UI. */
export function deleteProject(db: AppDatabase, projectId: number): { deletedTaskCount: number } {
  return db.transaction((tx) => {
    const { taskCount } = getProjectDeletionSummary(tx, projectId)
    tx.delete(projects).where(eq(projects.id, projectId)).run()
    return { deletedTaskCount: taskCount }
  })
}

/** How many projects there are in each status; all zero means first use. */
export function countProjects(db: AppDatabase): ProjectCounts {
  const rows = db
    .select({ status: projects.status, total: count() })
    .from(projects)
    .groupBy(projects.status)
    .all()
  const counts = Object.fromEntries(PROJECT_STATUS.map((status) => [status, 0])) as ProjectCounts
  for (const row of rows) counts[row.status] = row.total
  return counts
}

function findProject(db: DatabaseExecutor, projectId: number): ProjectRecord {
  const project = db.select().from(projects).where(eq(projects.id, projectId)).get()
  if (!project) throw projectNotFound(projectId)
  return project
}
