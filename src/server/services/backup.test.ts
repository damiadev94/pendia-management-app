import { afterEach, beforeEach, expect, it } from 'vitest'
import { parseWithInstants } from '@shared/json'
import type { BackupData } from '@shared/types'
import { backups } from '../db/schema'
import { openTestDatabase, type OpenedDatabase } from '../db/testing'
import { exportData, replaceData, saveDailyBackup } from './backup'
import { captureNote, convertNoteToTask } from './inbox'
import { createProject } from './projects'
import { completeTask, createTask } from './tasks'

const NOW = new Date(2026, 11, 25, 10, 0)
let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

async function seed(): Promise<void> {
  const { db } = opened
  const projectId = (await createProject(db, { type: 'trabajo', name: 'Landing' })).id
  const stage = await createTask(db, { projectId, kind: 'estadio', title: 'Hero' })
  const sub = await createTask(db, { projectId, parentId: stage.id, title: 'Ancho' })
  await completeTask(db, sub.id, NOW)
  const note = await captureNote(db, 'textos @landing', NOW)
  await convertNoteToTask(db, { inboxId: note.id, task: { projectId, title: 'Textos' } }, NOW)
}

it('a copy brings everything back exactly, after any change', async () => {
  const { db } = opened
  await seed()
  const before = await exportData(db)
  const stored = JSON.stringify(before)

  await createProject(db, { type: 'propio', name: 'Otro' })
  await opened.client.execute('DELETE FROM projects WHERE id = 1')
  await replaceData(db, parseWithInstants(stored) as BackupData)

  expect(await exportData(db)).toEqual(before)
})

it('saves one copy per day, from the first time it is asked, and keeps 14', async () => {
  const { db } = opened
  await saveDailyBackup(db, '2026-12-01')
  await seed()
  await saveDailyBackup(db, '2026-12-01')
  const [first] = await db.select().from(backups).all()
  expect((JSON.parse(first?.content ?? '') as BackupData).projects).toEqual([])

  for (let day = 2; day <= 16; day++) {
    await saveDailyBackup(db, `2026-12-${String(day).padStart(2, '0')}`)
  }
  const days = (await db.select({ day: backups.day }).from(backups).all()).map((row) => row.day)
  expect(days).toHaveLength(14)
  expect(days.sort()[0]).toBe('2026-12-03')
})
