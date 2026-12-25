import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { eq } from 'drizzle-orm'
import type { OpenedDatabase } from '../db/client'
import { inbox, tasks } from '../db/schema'
import { openTestDatabase } from '../db/testing'
import { DomainError } from './errors'
import { captureNote, convertNoteToTask, deleteNote, listPendingNotes } from './inbox'
import { createProject } from './projects'
import { getCaptureShortcut, saveCaptureShortcut } from './settings'

const NOW = new Date(2026, 11, 25, 10, 0)
let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.sqlite.close()
})

describe('inbox', () => {
  it('R6: keeps the original text exactly, and lists oldest first', () => {
    captureNote(opened.db, '  Pagué la luz $45000 @casa  ', NOW)
    captureNote(opened.db, 'Llamar a Ana mañana', new Date(NOW.getTime() + 1000))
    expect(listPendingNotes(opened.db).map((note) => note.rawText)).toEqual([
      '  Pagué la luz $45000 @casa  ',
      'Llamar a Ana mañana'
    ])
  })

  it('converts a note into a task and marks it sorted in one step', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const note = captureNote(opened.db, 'Wireframe @landing mañana 2h', NOW)
    const task = convertNoteToTask(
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
    expect(listPendingNotes(opened.db)).toEqual([])
    const row = opened.db.select().from(inbox).where(eq(inbox.id, note.id)).get()
    expect(row).toMatchObject({ taskId: task.id, rawText: 'Wireframe @landing mañana 2h' })
    expect(row?.processedAt).toEqual(NOW)
  })

  it('does not create the task when the note was already sorted, nor half-way on errors', () => {
    const note = captureNote(opened.db, 'Algo', NOW)
    convertNoteToTask(
      opened.db,
      { inboxId: note.id, task: { projectId: null, title: 'Algo' } },
      NOW
    )
    expect(() =>
      convertNoteToTask(
        opened.db,
        { inboxId: note.id, task: { projectId: null, title: 'Algo' } },
        NOW
      )
    ).toThrow(DomainError)

    const other = captureNote(opened.db, 'Otra', NOW)
    expect(() =>
      convertNoteToTask(
        opened.db,
        { inboxId: other.id, task: { projectId: 999, title: 'Otra' } },
        NOW
      )
    ).toThrow(/proyecto 999/)
    expect(listPendingNotes(opened.db).map((note) => note.id)).toEqual([other.id])
    expect(opened.db.select().from(tasks).all()).toHaveLength(1)
  })

  it('deletes a note; deleting it twice says it is gone', () => {
    const note = captureNote(opened.db, 'Borrar esto', NOW)
    deleteNote(opened.db, note.id)
    expect(listPendingNotes(opened.db)).toEqual([])
    expect(() => deleteNote(opened.db, note.id)).toThrow(/ya se haya borrado/)
  })
})

describe('settings', () => {
  it('starts with Ctrl+Alt+Space and saves a new shortcut', () => {
    expect(getCaptureShortcut(opened.db)).toBe('Control+Alt+Space')
    saveCaptureShortcut(opened.db, 'Control+Alt+K')
    expect(getCaptureShortcut(opened.db)).toBe('Control+Alt+K')
  })
})
