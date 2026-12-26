import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenedDatabase } from '../db/client'
import { inbox, projects, tasks } from '../db/schema'
import { openTestDatabase } from '../db/testing'
import { captureNote, convertNoteToTask, deleteNote } from './inbox'
import { createProject, deleteProject, setProjectStatus } from './projects'
import { completeTask, createTask, deleteTask, moveTask, planTask, setTaskTop } from './tasks'
import { restoreSnapshot, scopeOfProject, scopeOfTask, takeSnapshot } from './undo'

const NOW = new Date(2026, 11, 25, 10, 0)
let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.sqlite.close()
})

function everything(): unknown {
  const { db } = opened
  return {
    projects: db.select().from(projects).all(),
    tasks: db.select().from(tasks).all(),
    inbox: db.select().from(inbox).all()
  }
}

/** Runs the action, undoes it, and expects the database exactly as before. */
function expectUndoable(scope: () => Parameters<typeof takeSnapshot>[1], action: () => void): void {
  const before = everything()
  const snapshot = takeSnapshot(opened.db, scope())
  action()
  expect(everything()).not.toEqual(before)
  restoreSnapshot(opened.db, snapshot)
  expect(everything()).toEqual(before)
}

describe('undo', () => {
  let projectId: number
  let taskIds: number[]

  beforeEach(() => {
    projectId = createProject(opened.db, { type: 'trabajo', name: 'Landing' }).id
    taskIds = ['A', 'B', 'C'].map((title) => createTask(opened.db, { projectId, title }).id)
  })

  it('complete, plan, prioritize and move a task', () => {
    const [first, second] = taskIds as [number, number]
    expectUndoable(
      () => scopeOfTask(opened.db, first),
      () => completeTask(opened.db, first, NOW)
    )
    expectUndoable(
      () => scopeOfTask(opened.db, first),
      () => planTask(opened.db, first, '2026-12-25')
    )
    planTask(opened.db, second, '2026-12-25')
    expectUndoable(
      () => scopeOfTask(opened.db, second),
      () => setTaskTop(opened.db, second, '2026-12-25')
    )
    expectUndoable(
      () => scopeOfTask(opened.db, first),
      () => moveTask(opened.db, first, 'down')
    )
  })

  it('delete a task: it comes back with its id and position', () => {
    const [, middle] = taskIds as [number, number]
    expectUndoable(
      () => scopeOfTask(opened.db, middle),
      () => deleteTask(opened.db, middle, NOW)
    )
  })

  it('delete a project with its tasks and the note linked to one of them', () => {
    const note = captureNote(opened.db, 'D @landing', NOW)
    convertNoteToTask(opened.db, { inboxId: note.id, task: { projectId, title: 'D' } }, NOW)
    expectUndoable(
      () => scopeOfProject(projectId),
      () => deleteProject(opened.db, projectId)
    )
  })

  it('finish a project', () => {
    expectUndoable(
      () => scopeOfProject(projectId),
      () => setProjectStatus(opened.db, projectId, 'terminado')
    )
  })

  it('sorting a note: the task created goes away and the note is pending again', () => {
    const note = captureNote(opened.db, 'Nueva @landing', NOW)
    expectUndoable(
      () => ({ projectIds: [], taskGroups: [projectId], inboxIds: [note.id] }),
      () =>
        convertNoteToTask(opened.db, { inboxId: note.id, task: { projectId, title: 'Nueva' } }, NOW)
    )
  })

  it('delete a note', () => {
    const note = captureNote(opened.db, 'Borrame', NOW)
    expectUndoable(
      () => ({ projectIds: [], taskGroups: [], inboxIds: [note.id] }),
      () => deleteNote(opened.db, note.id)
    )
  })

  it('loose tasks are their own group', () => {
    const loose = createTask(opened.db, { projectId: null, title: 'Suelta' }).id
    expectUndoable(
      () => scopeOfTask(opened.db, loose),
      () => deleteTask(opened.db, loose, NOW)
    )
  })
})
