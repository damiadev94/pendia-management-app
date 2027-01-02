import {
  and,
  eq,
  getTableColumns,
  inArray,
  isNull,
  notInArray,
  or,
  sql,
  type SQL
} from 'drizzle-orm'
import { parseWithInstants } from '@shared/json'
import type { AppDatabase } from '../db/client'
import {
  inbox,
  projects,
  tasks,
  undoEntry,
  type InboxItem,
  type Project,
  type Task
} from '../db/schema'
import { DomainError } from './errors'

// Undo by snapshot: before an undoable action, the rows it can touch are copied; undo puts
// them back as they were. Only the last action can be undone, and any other write discards
// it (see rpc.ts), so restoring never overwrites a later change. The snapshot lives in the
// database: on Vercel the next request may reach another instance.

/** What an action can touch. A task group is a project's tasks, or the loose ones (null). */
export interface UndoScope {
  projectIds: number[]
  taskGroups: (number | null)[]
  inboxIds: number[]
}

export interface Snapshot {
  scope: UndoScope
  projects: Project[]
  tasks: Task[]
  inbox: InboxItem[]
}

export function emptyScope(): UndoScope {
  return { projectIds: [], taskGroups: [], inboxIds: [] }
}

/** The scope of an action on one task: its whole group, because positions can shift. */
export async function scopeOfTask(db: AppDatabase, taskId: number): Promise<UndoScope> {
  const task = await db
    .select({ projectId: tasks.projectId })
    .from(tasks)
    .where(eq(tasks.id, taskId))
    .get()
  // A missing task makes the action itself fail with a clear message; nothing to snapshot.
  if (!task) return emptyScope()
  return { projectIds: [], taskGroups: [task.projectId], inboxIds: [] }
}

export function scopeOfProject(projectId: number): UndoScope {
  return { projectIds: [projectId], taskGroups: [projectId], inboxIds: [] }
}

export async function takeSnapshot(db: AppDatabase, scope: UndoScope): Promise<Snapshot> {
  const projectRows =
    scope.projectIds.length > 0
      ? await db.select().from(projects).where(inArray(projects.id, scope.projectIds)).all()
      : []
  const taskRows =
    scope.taskGroups.length > 0
      ? await db
          .select()
          .from(tasks)
          .where(or(...scope.taskGroups.map(inGroup)))
          .all()
      : []
  const taskIds = taskRows.map((task) => task.id)
  // Notes linked to these tasks lose the link if the tasks are deleted (ON DELETE SET NULL).
  const inboxConditions: SQL[] = []
  if (scope.inboxIds.length > 0) inboxConditions.push(inArray(inbox.id, scope.inboxIds))
  if (taskIds.length > 0) inboxConditions.push(inArray(inbox.taskId, taskIds))
  const inboxRows =
    inboxConditions.length > 0
      ? await db
          .select()
          .from(inbox)
          .where(or(...inboxConditions))
          .all()
      : []
  return { scope, projects: projectRows, tasks: taskRows, inbox: inboxRows }
}

/** Puts every row of the snapshot back (an update to the same id leaves the id as is), and removes rows the action added to its scope. */
export async function restoreSnapshot(db: AppDatabase, snapshot: Snapshot): Promise<void> {
  await db.transaction(async (tx) => {
    if (snapshot.projects.length > 0) {
      await tx
        .insert(projects)
        .values(snapshot.projects)
        .onConflictDoUpdate({ target: projects.id, set: incomingValues(projects) })
        .run()
    }

    for (const group of snapshot.scope.taskGroups) {
      const keep = snapshot.tasks.filter((task) => task.projectId === group).map((task) => task.id)
      await tx
        .delete(tasks)
        .where(keep.length > 0 ? and(inGroup(group), notInArray(tasks.id, keep)) : inGroup(group))
        .run()
    }
    // Estadios before their subtasks: parent_id is checked on every insert.
    for (const rows of [
      snapshot.tasks.filter((task) => task.parentId === null),
      snapshot.tasks.filter((task) => task.parentId !== null)
    ]) {
      if (rows.length === 0) continue
      await tx
        .insert(tasks)
        .values(rows)
        .onConflictDoUpdate({ target: tasks.id, set: incomingValues(tasks) })
        .run()
    }

    if (snapshot.inbox.length > 0) {
      await tx
        .insert(inbox)
        .values(snapshot.inbox)
        .onConflictDoUpdate({ target: inbox.id, set: incomingValues(inbox) })
        .run()
    }
  })
}

/** Replaces what "Deshacer" would undo. Call it in the same transaction as the action. */
export async function saveUndo(
  db: AppDatabase,
  message: string,
  snapshot: Snapshot
): Promise<void> {
  const entry = { id: 1, message, snapshot: JSON.stringify(snapshot) }
  await db
    .insert(undoEntry)
    .values(entry)
    .onConflictDoUpdate({ target: undoEntry.id, set: entry })
    .run()
}

/** After a write that cannot be undone: undoing an older one would overwrite it. */
export async function discardUndo(db: AppDatabase): Promise<void> {
  await db.delete(undoEntry).run()
}

/** Undoes the last action, once. */
export async function undoLast(db: AppDatabase): Promise<{ message: string }> {
  return db.transaction(async (tx) => {
    const entry = await tx.select().from(undoEntry).get()
    if (!entry) throw new DomainError('NOTHING_TO_UNDO', 'No hay nada para deshacer.')
    await discardUndo(tx)
    await restoreSnapshot(tx, parseWithInstants(entry.snapshot) as Snapshot)
    const { message } = entry
    return { message: `Deshecho: ${message.charAt(0).toLowerCase()}${message.slice(1)}` }
  })
}

function inGroup(group: number | null): SQL {
  return group === null ? isNull(tasks.projectId) : eq(tasks.projectId, group)
}

/** For "on conflict do update": every column takes the value of the row being inserted. */
function incomingValues(table: typeof projects | typeof tasks | typeof inbox): Record<string, SQL> {
  return Object.fromEntries(
    Object.entries(getTableColumns(table)).map(([key, column]) => [
      key,
      sql`excluded.${sql.identifier(column.name)}`
    ])
  )
}
