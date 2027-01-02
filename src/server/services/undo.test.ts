import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { inbox, projects, tasks } from '../db/schema'
import { inOrder, openTestDatabase, type OpenedDatabase } from '../db/testing'
import { captureNote, convertNoteToTask, deleteNote } from './inbox'
import { createProject, deleteProject, setProjectStatus } from './projects'
import { completeTask, createTask, deleteTask, moveTask, planTask, setTaskTop } from './tasks'
import { restoreSnapshot, scopeOfProject, scopeOfTask, takeSnapshot, type UndoScope } from './undo'

const NOW = new Date(2026, 11, 25, 10, 0)
let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

async function everything(): Promise<unknown> {
  const { db } = opened
  return {
    projects: await db.select().from(projects).all(),
    tasks: await db.select().from(tasks).all(),
    inbox: await db.select().from(inbox).all()
  }
}

/** Runs the action, undoes it, and expects the database exactly as before. */
async function expectUndoable(
  scope: () => UndoScope | Promise<UndoScope>,
  action: () => Promise<unknown>
): Promise<void> {
  const before = await everything()
  const snapshot = await takeSnapshot(opened.db, await scope())
  await action()
  expect(await everything()).not.toEqual(before)
  await restoreSnapshot(opened.db, snapshot)
  expect(await everything()).toEqual(before)
}

describe('undo', () => {
  let projectId: number
  let taskIds: number[]

  beforeEach(async () => {
    projectId = (await createProject(opened.db, { type: 'trabajo', name: 'Landing' })).id
    taskIds = await inOrder(
      ['A', 'B', 'C'],
      async (title) => (await createTask(opened.db, { projectId, title })).id
    )
  })

  it('complete, plan, prioritize and move a task', async () => {
    const [first, second] = taskIds as [number, number]
    await expectUndoable(
      async () => await scopeOfTask(opened.db, first),
      async () => await completeTask(opened.db, first, NOW)
    )
    await expectUndoable(
      async () => await scopeOfTask(opened.db, first),
      async () => await planTask(opened.db, first, '2026-12-25')
    )
    await planTask(opened.db, second, '2026-12-25')
    await expectUndoable(
      async () => await scopeOfTask(opened.db, second),
      async () => await setTaskTop(opened.db, second, '2026-12-25')
    )
    await expectUndoable(
      async () => await scopeOfTask(opened.db, first),
      async () => await moveTask(opened.db, first, 'down')
    )
  })

  it('delete a task: it comes back with its id and position', async () => {
    const [, middle] = taskIds as [number, number]
    await expectUndoable(
      async () => await scopeOfTask(opened.db, middle),
      async () => await deleteTask(opened.db, middle, NOW)
    )
  })

  it('delete a project with its tasks and the note linked to one of them', async () => {
    const note = await captureNote(opened.db, 'D @landing', NOW)
    await convertNoteToTask(opened.db, { inboxId: note.id, task: { projectId, title: 'D' } }, NOW)
    await expectUndoable(
      () => scopeOfProject(projectId),
      async () => await deleteProject(opened.db, projectId)
    )
  })

  it('finish a project', async () => {
    await expectUndoable(
      () => scopeOfProject(projectId),
      async () => await setProjectStatus(opened.db, projectId, 'terminado')
    )
  })

  it('sorting a note: the task created goes away and the note is pending again', async () => {
    const note = await captureNote(opened.db, 'Nueva @landing', NOW)
    await expectUndoable(
      () => ({ projectIds: [], taskGroups: [projectId], inboxIds: [note.id] }),
      async () =>
        await convertNoteToTask(
          opened.db,
          { inboxId: note.id, task: { projectId, title: 'Nueva' } },
          NOW
        )
    )
  })

  it('delete a note', async () => {
    const note = await captureNote(opened.db, 'Borrame', NOW)
    await expectUndoable(
      () => ({ projectIds: [], taskGroups: [], inboxIds: [note.id] }),
      async () => await deleteNote(opened.db, note.id)
    )
  })

  it('loose tasks are their own group', async () => {
    const loose = (await createTask(opened.db, { projectId: null, title: 'Suelta' })).id
    await expectUndoable(
      async () => await scopeOfTask(opened.db, loose),
      async () => await deleteTask(opened.db, loose, NOW)
    )
  })
})
