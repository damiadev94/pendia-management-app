import { and, asc, count, eq, isNull, max, ne, type SQL } from 'drizzle-orm'
import { MAX_TOP_TASKS_PER_DAY } from '@shared/domain'
import type { CreateTaskInput, MoveDirection, UpdateTaskInput } from '@shared/schemas'
import type { AppDatabase, DatabaseExecutor } from '../db/client'
import type { TaskRecord } from '@shared/types'
import { projects, tasks } from '../db/schema'
import { DomainError, projectNotFound, taskNotFound } from './errors'

/** New tasks go to the end of their project (or of the loose tasks). */
/** Accepts a transaction too: sorting the inbox creates the task inside its own one. */
export function createTask(db: DatabaseExecutor, input: CreateTaskInput): TaskRecord {
  return db.transaction((tx) => {
    if (input.projectId !== null) {
      const project = tx
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, input.projectId))
        .get()
      if (!project) throw projectNotFound(input.projectId)
    }

    const last = tx
      .select({ position: max(tasks.position) })
      .from(tasks)
      .where(sameProject(input.projectId))
      .get()

    return tx
      .insert(tasks)
      .values({
        projectId: input.projectId,
        title: input.title,
        estimatedMinutes: input.estimatedMinutes ?? null,
        dueDate: input.dueDate ?? null,
        plannedFor: input.plannedFor ?? null,
        position: (last?.position ?? -1) + 1
      })
      .returning()
      .get()
  })
}

export function updateTask(db: AppDatabase, taskId: number, changes: UpdateTaskInput): TaskRecord {
  if (Object.keys(changes).length === 0) return findTask(db, taskId)
  const updated = db.update(tasks).set(changes).where(eq(tasks.id, taskId)).returning().get()
  if (!updated) throw taskNotFound(taskId)
  return updated
}

export function completeTask(db: AppDatabase, taskId: number, now: Date): TaskRecord {
  const updated = db
    .update(tasks)
    .set({ doneAt: now })
    .where(eq(tasks.id, taskId))
    .returning()
    .get()
  if (!updated) throw taskNotFound(taskId)
  return updated
}

/** Back to pending, at its previous position. */
export function reopenTask(db: AppDatabase, taskId: number): TaskRecord {
  const updated = db
    .update(tasks)
    .set({ doneAt: null })
    .where(eq(tasks.id, taskId))
    .returning()
    .get()
  if (!updated) throw taskNotFound(taskId)
  return updated
}

export function deleteTask(db: AppDatabase, taskId: number): void {
  const deleted = db.delete(tasks).where(eq(tasks.id, taskId)).returning({ id: tasks.id }).get()
  if (!deleted) throw taskNotFound(taskId)
}

/**
 * Plans a task for a day, or unplans it with null.
 * Moving it to a different day drops its priority: "Las tres" are chosen day by day.
 */
export function planTask(db: AppDatabase, taskId: number, day: string | null): TaskRecord {
  return db.transaction((tx) => {
    const task = findTask(tx, taskId)
    if (task.plannedFor === day) return task
    return tx
      .update(tasks)
      .set({ plannedFor: day, isTop: false })
      .where(eq(tasks.id, taskId))
      .returning()
      .get()
  })
}

/**
 * Rule R2: marks the task as one of "Las tres" for that day (planning it for that day).
 * At most three per day, done ones included. Checked inside an immediate transaction.
 */
export function setTaskTop(db: AppDatabase, taskId: number, day: string): TaskRecord {
  return db.transaction(
    (tx) => {
      findTask(tx, taskId)
      const row = tx
        .select({ topCount: count() })
        .from(tasks)
        .where(and(eq(tasks.plannedFor, day), eq(tasks.isTop, true), ne(tasks.id, taskId)))
        .get()
      if ((row?.topCount ?? 0) >= MAX_TOP_TASKS_PER_DAY) {
        throw new DomainError('TOP_LIMIT_REACHED', 'Ya elegiste tres')
      }
      return tx
        .update(tasks)
        .set({ plannedFor: day, isTop: true })
        .where(eq(tasks.id, taskId))
        .returning()
        .get()
    },
    { behavior: 'immediate' }
  )
}

/** Removes the priority; the task stays planned for the same day. */
export function clearTaskTop(db: AppDatabase, taskId: number): TaskRecord {
  const updated = db
    .update(tasks)
    .set({ isTop: false })
    .where(eq(tasks.id, taskId))
    .returning()
    .get()
  if (!updated) throw taskNotFound(taskId)
  return updated
}

/** Alt+↑ / Alt+↓: swaps a pending task with its neighbour. At the edge it does nothing. */
export function moveTask(db: AppDatabase, taskId: number, direction: MoveDirection): TaskRecord[] {
  return db.transaction((tx) => {
    const task = findTask(tx, taskId)
    if (task.doneAt !== null) {
      throw new DomainError('TASK_ALREADY_DONE', 'Las tareas terminadas no se reordenan.')
    }
    const order = listPendingIds(tx, task.projectId)
    const from = order.indexOf(taskId)
    const to = direction === 'up' ? from - 1 : from + 1
    if (to < 0 || to >= order.length) return listPending(tx, task.projectId)

    const neighbour = order[to] as number
    order[to] = taskId
    order[from] = neighbour
    writeOrder(tx, order)
    return listPending(tx, task.projectId)
  })
}

/**
 * Drag and drop: the full new order of the pending tasks. If the list no longer matches
 * (a task was added or completed meanwhile) nothing changes.
 */
export function reorderTasks(
  db: AppDatabase,
  projectId: number | null,
  orderedTaskIds: number[]
): TaskRecord[] {
  return db.transaction((tx) => {
    const current = listPendingIds(tx, projectId)
    const sameSet =
      current.length === orderedTaskIds.length &&
      new Set(orderedTaskIds).size === orderedTaskIds.length &&
      orderedTaskIds.every((id) => current.includes(id))
    if (!sameSet) {
      throw new DomainError(
        'STALE_ORDER',
        'La lista cambió mientras la ordenabas. Volvé a intentar.'
      )
    }
    writeOrder(tx, orderedTaskIds)
    return listPending(tx, projectId)
  })
}

function listPending(db: DatabaseExecutor, projectId: number | null): TaskRecord[] {
  return db
    .select()
    .from(tasks)
    .where(and(sameProject(projectId), isNull(tasks.doneAt)))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .all()
}

function listPendingIds(db: DatabaseExecutor, projectId: number | null): number[] {
  return listPending(db, projectId).map((task) => task.id)
}

// Renumbers 0..n-1 so positions never repeat after a move.
function writeOrder(db: DatabaseExecutor, orderedTaskIds: number[]): void {
  orderedTaskIds.forEach((id, position) => {
    db.update(tasks).set({ position }).where(eq(tasks.id, id)).run()
  })
}

function sameProject(projectId: number | null): SQL {
  return projectId === null ? isNull(tasks.projectId) : eq(tasks.projectId, projectId)
}

function findTask(db: DatabaseExecutor, taskId: number): TaskRecord {
  const task = db.select().from(tasks).where(eq(tasks.id, taskId)).get()
  if (!task) throw taskNotFound(taskId)
  return task
}
