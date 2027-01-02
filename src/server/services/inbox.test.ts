import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import { inbox, tasks } from '../db/schema'
import { openTestDatabase, type OpenedDatabase } from '../db/testing'
import { DomainError } from './errors'
import { captureNote, convertNoteToTask, deleteNote, listPendingNotes } from './inbox'
import { createProject } from './projects'

const NOW = new Date(2026, 11, 25, 10, 0)
let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

describe('inbox', () => {
  it('R6: keeps the original text exactly, and lists oldest first', async () => {
    await captureNote(opened.db, '  Pagué la luz $45000 @casa  ', NOW)
    await captureNote(opened.db, 'Llamar a Ana mañana', new Date(NOW.getTime() + 1000))
    expect((await listPendingNotes(opened.db)).map((note) => note.rawText)).toEqual([
      '  Pagué la luz $45000 @casa  ',
      'Llamar a Ana mañana'
    ])
  })

  it('converts a note into a task and marks it sorted in one step', async () => {
    const project = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const note = await captureNote(opened.db, 'Wireframe @landing mañana 2h', NOW)
    const task = await convertNoteToTask(
      opened.db,
      {
        inboxId: note.id,
        task: {
          projectId: project.id,
          title: 'Wireframe',
          plannedFor: '2026-12-26',
          estimatedMinutes: 120
        }
      },
      NOW
    )
    expect(task).toMatchObject({
      projectId: project.id,
      plannedFor: '2026-12-26',
      estimatedMinutes: 120
    })
    expect(await listPendingNotes(opened.db)).toEqual([])
    const row = await opened.db.select().from(inbox).where(eq(inbox.id, note.id)).get()
    expect(row).toMatchObject({ taskId: task.id, rawText: 'Wireframe @landing mañana 2h' })
    expect(row?.processedAt).toEqual(NOW)
  })

  it('does not create the task when the note was already sorted, nor half-way on errors', async () => {
    const note = await captureNote(opened.db, 'Algo', NOW)
    await convertNoteToTask(
      opened.db,
      { inboxId: note.id, task: { projectId: null, title: 'Algo' } },
      NOW
    )
    await expect(
      async () =>
        await convertNoteToTask(
          opened.db,
          { inboxId: note.id, task: { projectId: null, title: 'Algo' } },
          NOW
        )
    ).rejects.toThrow(DomainError)

    const other = await captureNote(opened.db, 'Otra', NOW)
    await expect(
      async () =>
        await convertNoteToTask(
          opened.db,
          { inboxId: other.id, task: { projectId: 999, title: 'Otra' } },
          NOW
        )
    ).rejects.toThrow(/proyecto 999/)
    expect((await listPendingNotes(opened.db)).map((note) => note.id)).toEqual([other.id])
    expect(await opened.db.select().from(tasks).all()).toHaveLength(1)
  })

  it('deletes a note; deleting it twice says it is gone', async () => {
    const note = await captureNote(opened.db, 'Borrar esto', NOW)
    await deleteNote(opened.db, note.id)
    expect(await listPendingNotes(opened.db)).toEqual([])
    await expect(async () => await deleteNote(opened.db, note.id)).rejects.toThrow(
      /ya se haya borrado/
    )
  })
})
