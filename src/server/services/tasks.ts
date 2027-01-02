import { and, asc, count, eq, inArray, isNull, max, ne, sql, type SQL } from 'drizzle-orm'
import { MAX_TOP_TASKS_PER_DAY, type TaskKind } from '@shared/domain'
import type { CreateTaskInput, MoveDirection, UpdateTaskInput } from '@shared/schemas'
import type { AppDatabase } from '../db/client'
import type { TaskRecord } from '@shared/types'
import { projects, tasks } from '../db/schema'
import { DomainError, projectNotFound, taskNotFound } from './errors'

// Rule R10: a paso is done by hand; an estadio only groups subtasks and is done exactly when
// it has subtasks and all of them are done. Every write that can change that calls
// syncStageDone inside the same transaction.

/**
 * New tasks go to the end of their siblings: the project's top-level list, the estadio's
 * subtasks, or the loose tasks. Accepts a transaction too: sorting the inbox creates the
 * task inside its own one.
 */
export async function createTask(db: AppDatabase, input: CreateTaskInput): Promise<TaskRecord> {
  const kind = input.kind ?? 'paso'
  const parentId = input.parentId ?? null
  return await db.transaction(async (tx) => {
    if (input.projectId !== null) {
      const project = await tx
        .select({ id: projects.id })
        .from(projects)
        .where(eq(projects.id, input.projectId))
        .get()
      if (!project) throw projectNotFound(input.projectId)
    }

    if (kind === 'estadio') {
      if (input.projectId === null) {
        throw stageRule('Un estadio va siempre dentro de un proyecto.')
      }
      if (parentId !== null) {
        throw stageRule('Un estadio no puede ir dentro de otro estadio.')
      }
      if (input.plannedFor || input.estimatedMinutes) {
        throw stageRule('Un estadio no se planifica ni lleva duración: sus subtareas sí.')
      }
    }
    if (parentId !== null) await findStage(tx, parentId, input.projectId)

    const last = await tx
      .select({ position: max(tasks.position) })
      .from(tasks)
      .where(siblingsOf(input.projectId, parentId))
      .get()

    const created = await tx
      .insert(tasks)
      .values({
        projectId: input.projectId,
        kind,
        parentId,
        title: input.title,
        estimatedMinutes: input.estimatedMinutes ?? null,
        dueDate: input.dueDate ?? null,
        plannedFor: input.plannedFor ?? null,
        position: (last?.position ?? -1) + 1
      })
      .returning()
      .get()

    // A new pending subtask reopens a done estadio; it can never finish it.
    if (parentId !== null) await syncStageDone(tx, parentId, null)
    return created
  })
}

export async function updateTask(
  db: AppDatabase,
  taskId: number,
  changes: UpdateTaskInput
): Promise<TaskRecord> {
  return await db.transaction(async (tx) => {
    const task = await findTask(tx, taskId)
    if (Object.keys(changes).length === 0) return task
    if (task.kind === 'estadio' && changes.estimatedMinutes) {
      throw stageRule('La duración de un estadio es la suma de sus subtareas.')
    }
    return await tx.update(tasks).set(changes).where(eq(tasks.id, taskId)).returning().get()
  })
}

export async function completeTask(
  db: AppDatabase,
  taskId: number,
  now: Date
): Promise<TaskRecord> {
  return await db.transaction(async (tx) => {
    const task = await findTask(tx, taskId)
    if (task.kind === 'estadio') {
      throw stageRule('Un estadio se termina solo, al completar todas sus subtareas.')
    }
    const updated = await tx
      .update(tasks)
      .set({ doneAt: now })
      .where(eq(tasks.id, taskId))
      .returning()
      .get()
    if (task.parentId !== null) await syncStageDone(tx, task.parentId, now)
    return updated
  })
}

/** Back to pending, at its previous position. Reopening a subtask reopens its estadio. */
export async function reopenTask(db: AppDatabase, taskId: number): Promise<TaskRecord> {
  return await db.transaction(async (tx) => {
    const task = await findTask(tx, taskId)
    if (task.kind === 'estadio') {
      throw stageRule('Un estadio vuelve a estar pendiente al reabrir una de sus subtareas.')
    }
    const updated = await tx
      .update(tasks)
      .set({ doneAt: null })
      .where(eq(tasks.id, taskId))
      .returning()
      .get()
    if (task.parentId !== null) await syncStageDone(tx, task.parentId, null)
    return updated
  })
}

/**
 * Deleting an estadio takes its subtasks with it (FK cascade; the UI confirms first).
 * Deleting the last pending subtask can leave the estadio done, hence `now`.
 */
export async function deleteTask(db: AppDatabase, taskId: number, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    const task = await findTask(tx, taskId)
    await tx.delete(tasks).where(eq(tasks.id, taskId)).run()
    if (task.parentId !== null) await syncStageDone(tx, task.parentId, now)
  })
}

/** How many subtasks deleting this task takes with it, for the confirmation. */
export async function countSubtasks(db: AppDatabase, taskId: number): Promise<number> {
  const row = await db
    .select({ total: count() })
    .from(tasks)
    .where(eq(tasks.parentId, taskId))
    .get()
  return row?.total ?? 0
}

/**
 * Paso → estadio: only a pending top-level paso of a project. It leaves the day and drops
 * its duration, which an estadio does not have. Estadio → paso: only without subtasks.
 */
export async function setTaskKind(
  db: AppDatabase,
  taskId: number,
  kind: TaskKind
): Promise<TaskRecord> {
  return await db.transaction(async (tx) => {
    const task = await findTask(tx, taskId)
    if (task.kind === kind) return task

    if (kind === 'estadio') {
      if (task.projectId === null) {
        throw stageRule('Un estadio va siempre dentro de un proyecto.')
      }
      if (task.parentId !== null) {
        throw stageRule('Una subtarea no puede ser un estadio: hay un solo nivel.')
      }
      if (task.doneAt !== null) {
        throw new DomainError('TASK_ALREADY_DONE', 'Reabrí la tarea antes de convertirla.')
      }
      return await tx
        .update(tasks)
        .set({ kind, plannedFor: null, isTop: false, estimatedMinutes: null })
        .where(eq(tasks.id, taskId))
        .returning()
        .get()
    }

    if ((await countSubtasks(tx, taskId)) > 0) {
      throw stageRule('Para convertirlo en paso, primero sacale las subtareas.')
    }
    // An empty estadio is pending, so the paso starts pending too.
    return await tx
      .update(tasks)
      .set({ kind, doneAt: null })
      .where(eq(tasks.id, taskId))
      .returning()
      .get()
  })
}

/**
 * Plans a task for a day, or unplans it with null.
 * Moving it to a different day drops its priority: it is chosen day by day.
 */
export async function planTask(
  db: AppDatabase,
  taskId: number,
  day: string | null
): Promise<TaskRecord> {
  return await db.transaction(async (tx) => {
    const task = await findTask(tx, taskId)
    if (task.plannedFor === day) return task
    if (task.kind === 'estadio') throw stageNotPlannable()
    return await tx
      .update(tasks)
      .set({ plannedFor: day, isTop: false })
      .where(eq(tasks.id, taskId))
      .returning()
      .get()
  })
}

/**
 * Rule R2: marks the task as a priority for that day (planning it for that day).
 * At most three per day, done ones included. Checked inside an immediate transaction.
 */
export async function setTaskTop(
  db: AppDatabase,
  taskId: number,
  day: string
): Promise<TaskRecord> {
  return await db.transaction(
    async (tx) => {
      const task = await findTask(tx, taskId)
      if (task.kind === 'estadio') throw stageNotPlannable()
      const row = await tx
        .select({ topCount: count() })
        .from(tasks)
        .where(and(eq(tasks.plannedFor, day), eq(tasks.isTop, true), ne(tasks.id, taskId)))
        .get()
      if ((row?.topCount ?? 0) >= MAX_TOP_TASKS_PER_DAY) {
        throw new DomainError('TOP_LIMIT_REACHED', 'Ya elegiste tres')
      }
      return await tx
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
export async function clearTaskTop(db: AppDatabase, taskId: number): Promise<TaskRecord> {
  const updated = await db
    .update(tasks)
    .set({ isTop: false })
    .where(eq(tasks.id, taskId))
    .returning()
    .get()
  if (!updated) throw taskNotFound(taskId)
  return updated
}

/**
 * Alt+↑ / Alt+↓: swaps a pending task with its neighbour among its siblings (a subtask
 * stays inside its estadio). At the edge it does nothing.
 */
export async function moveTask(
  db: AppDatabase,
  taskId: number,
  direction: MoveDirection
): Promise<TaskRecord[]> {
  return await db.transaction(async (tx) => {
    const task = await findTask(tx, taskId)
    if (task.doneAt !== null) {
      throw new DomainError('TASK_ALREADY_DONE', 'Las tareas terminadas no se reordenan.')
    }
    const order = await listPendingIds(tx, task.projectId, task.parentId)
    const from = order.indexOf(taskId)
    const to = direction === 'up' ? from - 1 : from + 1
    if (to < 0 || to >= order.length) return await listPending(tx, task.projectId, task.parentId)

    const neighbour = order[to] as number
    order[to] = taskId
    order[from] = neighbour
    await writeOrder(tx, order)
    return await listPending(tx, task.projectId, task.parentId)
  })
}

/**
 * Drag and drop: the full new order of the pending siblings. If the list no longer matches
 * (a task was added or completed meanwhile) nothing changes.
 */
export async function reorderTasks(
  db: AppDatabase,
  projectId: number | null,
  parentId: number | null,
  orderedTaskIds: number[]
): Promise<TaskRecord[]> {
  return await db.transaction(async (tx) => {
    if (parentId !== null) await findStage(tx, parentId, projectId)
    const current = await listPendingIds(tx, projectId, parentId)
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
    await writeOrder(tx, orderedTaskIds)
    return await listPending(tx, projectId, parentId)
  })
}

/**
 * Rule R10: an estadio is done when it has subtasks and all are done; otherwise pending.
 * Keeps the original instant if it was already done. `now` may be null only for writes
 * that add a pending subtask, which can never finish the estadio.
 */
export async function syncStageDone(
  db: AppDatabase,
  stageId: number,
  now: Date | null
): Promise<void> {
  const stage = await findTask(db, stageId)
  const row = await db
    .select({ total: count(), done: count(tasks.doneAt) })
    .from(tasks)
    .where(eq(tasks.parentId, stageId))
    .get()
  const total = row?.total ?? 0
  const allDone = total > 0 && row?.done === total
  if (allDone && stage.doneAt === null && now === null) {
    throw new Error(`syncStageDone(${stageId}) would finish the estadio but got no instant`)
  }
  const doneAt = allDone ? (stage.doneAt ?? now) : null
  if (doneAt?.getTime() === stage.doneAt?.getTime()) return
  await db.update(tasks).set({ doneAt }).where(eq(tasks.id, stageId)).run()
}

async function listPending(
  db: AppDatabase,
  projectId: number | null,
  parentId: number | null
): Promise<TaskRecord[]> {
  return await db
    .select()
    .from(tasks)
    .where(and(siblingsOf(projectId, parentId), isNull(tasks.doneAt)))
    .orderBy(asc(tasks.position), asc(tasks.id))
    .all()
}

async function listPendingIds(
  db: AppDatabase,
  projectId: number | null,
  parentId: number | null
): Promise<number[]> {
  return (await listPending(db, projectId, parentId)).map((task) => task.id)
}

// Renumbers 0..n-1 so positions never repeat after a move.
// One statement: with a remote database, one per task would take a round trip each.
async function writeOrder(db: AppDatabase, orderedTaskIds: number[]): Promise<void> {
  if (orderedTaskIds.length === 0) return
  const cases = orderedTaskIds.map((id, position) => sql`when ${id} then ${position}`)
  await db
    .update(tasks)
    .set({ position: sql`case ${tasks.id} ${sql.join(cases, sql` `)} end` })
    .where(inArray(tasks.id, orderedTaskIds))
    .run()
}

/** Tasks that share an order: same project (or loose) and same estadio (or top level). */
function siblingsOf(projectId: number | null, parentId: number | null): SQL {
  const inProject = projectId === null ? isNull(tasks.projectId) : eq(tasks.projectId, projectId)
  const underParent = parentId === null ? isNull(tasks.parentId) : eq(tasks.parentId, parentId)
  return and(inProject, underParent) as SQL
}

/** The estadio a subtask goes into: it must exist, be an estadio and be in that project. */
async function findStage(
  db: AppDatabase,
  stageId: number,
  projectId: number | null
): Promise<TaskRecord> {
  const stage = await findTask(db, stageId)
  if (stage.kind !== 'estadio') {
    throw stageRule('Solo un estadio puede tener subtareas.')
  }
  if (stage.projectId !== projectId) {
    throw stageRule('La subtarea tiene que ser del mismo proyecto que su estadio.')
  }
  return stage
}

async function findTask(db: AppDatabase, taskId: number): Promise<TaskRecord> {
  const task = await db.select().from(tasks).where(eq(tasks.id, taskId)).get()
  if (!task) throw taskNotFound(taskId)
  return task
}

function stageRule(message: string): DomainError {
  return new DomainError('STAGE_RULE', message)
}

function stageNotPlannable(): DomainError {
  return stageRule('Un estadio no se planifica: elegí una de sus subtareas.')
}
