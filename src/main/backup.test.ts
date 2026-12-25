import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  BACKUPS_TO_KEEP,
  createDailyBackup,
  describeBackupError,
  findLatestDailyBackupDay,
  pruneBackups
} from './backup'

let workDirectory: string
let backupsDirectory: string
let sqlite: Database.Database

beforeEach(() => {
  workDirectory = mkdtempSync(join(tmpdir(), 'organizador-backup-'))
  backupsDirectory = join(workDirectory, 'copias')
  sqlite = new Database(join(workDirectory, 'app.db'))
  sqlite.pragma('journal_mode = WAL')
  sqlite.exec(`CREATE TABLE notes (text TEXT NOT NULL); INSERT INTO notes VALUES ('hola');`)
})

afterEach(() => {
  sqlite.close()
  rmSync(workDirectory, { recursive: true, force: true })
})

describe('createDailyBackup', () => {
  it('creates a readable copy that includes data still in the WAL', async () => {
    const result = await createDailyBackup(sqlite, backupsDirectory, '2026-12-25')

    expect(result.status).toBe('created')
    const copy = new Database(result.filePath, { readonly: true })
    expect(copy.prepare('SELECT text FROM notes').get()).toEqual({ text: 'hola' })
    copy.close()
  })

  it('takes only one copy per day', async () => {
    await createDailyBackup(sqlite, backupsDirectory, '2026-12-25')
    const second = await createDailyBackup(sqlite, backupsDirectory, '2026-12-25')

    expect(second.status).toBe('already-exists')
    expect(readdirSync(backupsDirectory)).toEqual(['diaria-2026-12-25.db'])
  })

  it(`keeps only the newest ${BACKUPS_TO_KEEP}`, async () => {
    for (let day = 1; day <= 20; day++) {
      await createDailyBackup(sqlite, backupsDirectory, `2026-12-${String(day).padStart(2, '0')}`)
    }

    const files = readdirSync(backupsDirectory).sort()
    expect(files).toHaveLength(BACKUPS_TO_KEEP)
    expect(files[0]).toBe('diaria-2026-12-07.db')
    expect(files.at(-1)).toBe('diaria-2026-12-20.db')
  })

  it('leaves no partial file when the backup fails', async () => {
    sqlite.close()
    await expect(createDailyBackup(sqlite, backupsDirectory, '2026-12-25')).rejects.toThrow()
    expect(existsSync(join(backupsDirectory, 'diaria-2026-12-25.db'))).toBe(false)
    expect(existsSync(join(backupsDirectory, 'diaria-2026-12-25.db.tmp'))).toBe(false)
    sqlite = new Database(':memory:') // so afterEach can close it
  })
})

describe('pruneBackups', () => {
  it('ignores files with another prefix', () => {
    writeFileSync(join(workDirectory, 'antes-de-migrar-2026-01-01-1000.db'), '')
    writeFileSync(join(workDirectory, 'diaria-2026-01-01.db'), '')
    writeFileSync(join(workDirectory, 'diaria-2026-01-02.db'), '')

    const deleted = pruneBackups(workDirectory, 'diaria-', 1)

    expect(deleted).toEqual(['diaria-2026-01-01.db'])
    expect(existsSync(join(workDirectory, 'antes-de-migrar-2026-01-01-1000.db'))).toBe(true)
  })
})

describe('findLatestDailyBackupDay', () => {
  it('returns null when there are no copies or no folder', () => {
    expect(findLatestDailyBackupDay(backupsDirectory)).toBeNull()
  })

  it('returns the newest day', async () => {
    await createDailyBackup(sqlite, backupsDirectory, '2026-12-24')
    await createDailyBackup(sqlite, backupsDirectory, '2026-12-25')
    expect(findLatestDailyBackupDay(backupsDirectory)).toBe('2026-12-25')
  })
})

describe('describeBackupError', () => {
  it('explains a full disk and what to do', () => {
    const error = Object.assign(new Error('disk full'), { code: 'ENOSPC' })
    expect(describeBackupError(error)).toBe(
      'No pude guardar la copia de hoy: el disco está lleno. Liberá espacio y volvé a intentar.'
    )
  })
})
