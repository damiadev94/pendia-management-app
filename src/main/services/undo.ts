import { and, eq, inArray, isNull, notInArray, type SQL } from 'drizzle-orm'
import type { AppDatabase } from '../db/client'
import { inbox, projects, tasks, type InboxItem, type Project, type Task } from '../db/schema'
import { DomainError } from './errors'

// Undo by snapshot: before an undoable action, the rows it can touch are copied; undo puts
// them back as they were. Only the last action can be undone, and any other write discards
// it (see ipc.ts), so restoring never overwrites a later change.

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
export function scopeOfTask(db: AppDatabase, taskId: number): UndoScope {
  const task = db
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

export function takeSnapshot(db: AppDatabase, scope: UndoScope): Snapshot {
  const projectRows =
    scope.projectIds.length > 0
      ? db.select().from(projects).where(inArray(projects.id, scope.projectIds)).all()
      : []
  const taskRows = scope.taskGroups.flatMap((group) =>
    db.select().from(tasks).where(inGroup(group)).all()
  )
  const taskIds = taskRows.map((task) => task.id)
  // Notes linked to these tasks lose the link if the tasks are deleted (ON DELETE SET NULL).
  const inboxConditions: SQL[] = []
  if (scope.inboxIds.length > 0) inboxConditions.push(inArray(inbox.id, scope.inboxIds))
  if (taskIds.length > 0) inboxConditions.push(inArray(inbox.taskId, taskIds))
  const inboxRows = inboxConditions.flatMap((condition) =>
    db.select().from(inbox).where(condition).all()
  )
  const uniqueInbox = [...new Map(inboxRows.map((row) => [row.id, row])).values()]
  return { scope, projects: projectRows, tasks: taskRows, inbox: uniqueInbox }
}

/** Puts every row of the snapshot back (an update to the same id leaves the id as is), and removes rows the action added to its scope. */
export function restoreSnapshot(db: AppDatabase, snapshot: Snapshot): void {
  db.transaction((tx) => {
    for (const row of snapshot.projects) {
      tx.insert(projects).values(row).onConflictDoUpdate({ target: projects.id, set: row }).run()
    }

    for (const group of snapshot.scope.taskGroups) {
      const keep = snapshot.tasks.filter((task) => task.projectId === group).map((task) => task.id)
      tx.delete(tasks)
        .where(keep.length > 0 ? and(inGroup(group), notInArray(tasks.id, keep)) : inGroup(group))
        .run()
    }
    // Estadios before their subtasks: parent_id is checked on every insert.
    const parentsFirst = [...snapshot.tasks].sort(
      (a, b) => Number(a.parentId !== null) - Number(b.parentId !== null)
    )
    for (const row of parentsFirst) {
      tx.insert(tasks).values(row).onConflictDoUpdate({ target: tasks.id, set: row }).run()
    }

    for (const row of snapshot.inbox) {
      tx.insert(inbox).values(row).onConflictDoUpdate({ target: inbox.id, set: row }).run()
    }
  })
}

export function nothingToUndo(): DomainError {
  return new DomainError('NOTHING_TO_UNDO', 'No hay nada para deshacer.')
}

function inGroup(group: number | null): SQL {
  return group === null ? isNull(tasks.projectId) : eq(tasks.projectId, group)
}
