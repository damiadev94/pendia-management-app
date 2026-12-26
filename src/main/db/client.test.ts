import {
<<<<<<< HEAD
  copyFileSync,
=======
  cpSync,
>>>>>>> 55ccdc4024f719e0494596ec75a76d83788e5dca
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import Database from 'better-sqlite3'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { countPendingMigrations, openDatabase, type OpenedDatabase } from './client'

const migrationsFolder = resolve('src/main/db/migrations')
const now = new Date(2026, 11, 25, 13, 52, 10)

let workDirectory: string
let filePath: string
let backupsDirectory: string
const opened: OpenedDatabase[] = []

async function open(): Promise<OpenedDatabase> {
  const result = await openDatabase({ filePath, migrationsFolder, backupsDirectory, now })
  opened.push(result)
  return result
}

beforeEach(() => {
  workDirectory = mkdtempSync(join(tmpdir(), 'organizador-db-'))
  filePath = join(workDirectory, 'datos', 'organizador.db')
  backupsDirectory = join(workDirectory, 'datos', 'copias')
})

afterEach(() => {
  for (const database of opened.splice(0)) {
    if (database.sqlite.open) database.sqlite.close()
  }
  rmSync(workDirectory, { recursive: true, force: true })
})

describe('openDatabase', () => {
  it('creates a new database with WAL, foreign keys, all tables and the settings row', async () => {
    const { sqlite, appliedMigrations, preMigrationBackupPath } = await open()

    expect(sqlite.pragma('journal_mode', { simple: true })).toBe('wal')
    expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1)
    const tables = sqlite
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name`)
      .all()
      .map((row) => (row as { name: string }).name)
    expect(tables).toEqual(expect.arrayContaining(['inbox', 'projects', 'settings', 'tasks']))
    expect(sqlite.prepare('SELECT * FROM settings').all()).toEqual([
      { id: 1, daily_capacity_minutes: 360, capture_shortcut: 'Control+Alt+Space' }
    ])
    expect(appliedMigrations).toBeGreaterThan(0)
    // Nothing to protect in a brand-new file.
    expect(preMigrationBackupPath).toBeNull()
  })

  it('does not migrate or back up again on a second open, and keeps data', async () => {
    const first = await open()
    first.sqlite
      .prepare(`INSERT INTO projects (type, name, created_at) VALUES ('trabajo', 'Landing', 0)`)
      .run()
    first.sqlite.close()

    const second = await open()

    expect(second.appliedMigrations).toBe(0)
    expect(second.preMigrationBackupPath).toBeNull()
    expect(second.sqlite.prepare('SELECT name FROM projects').all()).toEqual([{ name: 'Landing' }])
    expect(second.sqlite.prepare('SELECT count(*) AS n FROM settings').get()).toEqual({ n: 1 })
  })

  it('backs up an existing database before running pending migrations', async () => {
    mkdirSync(join(workDirectory, 'datos'), { recursive: true })
    const existing = new Database(filePath)
    existing.exec(`CREATE TABLE legacy (value TEXT); INSERT INTO legacy VALUES ('previo');`)
    existing.close()

    const { preMigrationBackupPath } = await open()

    expect(preMigrationBackupPath).not.toBeNull()
    expect(readdirSync(backupsDirectory)).toEqual(['antes-de-migrar-2026-12-25-135210.db'])
    const copy = new Database(preMigrationBackupPath as string, { readonly: true })
    expect(copy.prepare('SELECT value FROM legacy').get()).toEqual({ value: 'previo' })
    // The copy is from before migrating: it has no app tables yet.
    expect(
      copy.prepare(`SELECT 1 FROM sqlite_master WHERE name = 'projects'`).get()
    ).toBeUndefined()
    copy.close()
  })

  it('enforces foreign keys: deleting a project deletes its tasks (R5 cascade)', async () => {
    const { sqlite } = await open()
    sqlite
      .prepare(`INSERT INTO projects (id, type, name, created_at) VALUES (1, 'propio', 'Casa', 0)`)
      .run()
    sqlite
      .prepare(`INSERT INTO tasks (project_id, title, created_at) VALUES (1, 'Pintar', 0)`)
      .run()

    sqlite.prepare('DELETE FROM projects WHERE id = 1').run()

    expect(sqlite.prepare('SELECT count(*) AS n FROM tasks').get()).toEqual({ n: 0 })
  })
})

describe('updating the app over existing data', () => {
  // A migrations folder as version 1.0.0 shipped it: only the first migration.
  function migrationsOfVersion100(): string {
    const folder = join(workDirectory, 'migraciones-1.0.0')
    cpSync(migrationsFolder, folder, { recursive: true })
    const journalPath = join(folder, 'meta', '_journal.json')
    const journal = JSON.parse(readFileSync(journalPath, 'utf8')) as { entries: unknown[] }
    writeFileSync(journalPath, JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }))
    return folder
  }

  it('keeps every row of a 1.0.0 database and backs it up first', async () => {
    const old = await openDatabase({
      filePath,
      migrationsFolder: migrationsOfVersion100(),
      backupsDirectory,
      now
    })
    old.sqlite.exec(`
      INSERT INTO projects (id, type, status, name, notes, due_date, created_at) VALUES
        (1, 'trabajo', 'activo', 'Landing', 'Ver referencias', '2027-01-15', 10),
        (2, 'propio', 'terminado', 'Mudanza', '', NULL, 20);
      INSERT INTO tasks (id, project_id, title, position, planned_for, is_top, done_at, created_at) VALUES
        (1, 1, 'Wireframe', 0, '2026-12-25', 1, NULL, 30),
        (2, 1, 'Textos', 1, NULL, 0, 99, 40),
        (3, 2, 'Cajas', 0, NULL, 0, 99, 50),
        (4, NULL, 'Pagar internet', 0, NULL, 0, NULL, 60);
      INSERT INTO inbox (id, raw_text, created_at, processed_at, task_id) VALUES
        (1, 'wireframe @landing', 70, 80, 1), (2, 'pagué 45.000', 90, NULL, NULL);
      UPDATE settings SET capture_shortcut = 'Control+Alt+N';
    `)
    const readAll = (sqlite: Database.Database): unknown[][] =>
      ['projects', 'tasks', 'inbox', 'settings'].map((table) =>
        sqlite.prepare(`SELECT * FROM ${table} ORDER BY id`).all()
      )
    const before = readAll(old.sqlite)
    old.sqlite.close()

    const updated = await open()

    const [projectsBefore = [], ...othersBefore] = before
    const [projectsAfter, ...othersAfter] = readAll(updated.sqlite)
    expect(projectsAfter).toEqual(projectsBefore.map((row) => ({ ...(row as object), ongoing: 0 })))
    expect(othersAfter).toEqual(othersBefore)
    const copy = new Database(updated.preMigrationBackupPath as string, { readonly: true })
    expect(readAll(copy)).toEqual(before)
    copy.close()
  })

  it('no migration rebuilds a table: dropping the old one would cascade into its tasks', () => {
    const sqlFiles = readdirSync(migrationsFolder).filter((file) => file.endsWith('.sql'))
    for (const file of sqlFiles) {
      expect(readFileSync(join(migrationsFolder, file), 'utf8'), file).not.toMatch(/DROP TABLE/i)
    }
  })
})

describe('countPendingMigrations', () => {
  it('counts every migration on an empty database and none after migrating', async () => {
    const empty = new Database(':memory:')
    const total = countPendingMigrations(empty, migrationsFolder)
    empty.close()
    expect(total).toBeGreaterThan(0)

    const { sqlite } = await open()
    expect(countPendingMigrations(sqlite, migrationsFolder)).toBe(0)
    expect(existsSync(filePath)).toBe(true)
  })
})

describe('migration 0001_estadios', () => {
  // A copy of the migrations folder that stops at 0000, to build a database from before.
  function migrationsUpToInicial(): string {
    const folder = join(workDirectory, 'migraciones-0000')
    mkdirSync(join(folder, 'meta'), { recursive: true })
    copyFileSync(join(migrationsFolder, '0000_inicial.sql'), join(folder, '0000_inicial.sql'))
    const journal = JSON.parse(
      readFileSync(join(migrationsFolder, 'meta', '_journal.json'), 'utf8')
    ) as { entries: unknown[] }
    writeFileSync(
      join(folder, 'meta', '_journal.json'),
      JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) })
    )
    return folder
  }

  it('keeps tasks and inbox links of an existing database, as pasos', async () => {
    const old = await openDatabase({
      filePath,
      migrationsFolder: migrationsUpToInicial(),
      backupsDirectory,
      now
    })
    old.sqlite.exec(`
      INSERT INTO projects (id, type, name, created_at) VALUES (1, 'trabajo', 'Landing', 0);
      INSERT INTO tasks (id, project_id, title, position, planned_for, is_top, created_at)
        VALUES (1, 1, 'Wireframe', 0, '2026-12-25', 1, 0);
      INSERT INTO inbox (id, raw_text, created_at, processed_at, task_id)
        VALUES (1, 'wireframe @landing', 0, 0, 1);
    `)
    old.sqlite.close()

    const { sqlite, appliedMigrations, preMigrationBackupPath } = await open()

    expect(appliedMigrations).toBe(1)
    expect(preMigrationBackupPath).not.toBeNull()
    expect(sqlite.prepare('SELECT id, kind, parent_id, is_top FROM tasks').all()).toEqual([
      { id: 1, kind: 'paso', parent_id: null, is_top: 1 }
    ])
    expect(sqlite.prepare('SELECT task_id FROM inbox').get()).toEqual({ task_id: 1 })
    expect(sqlite.pragma('foreign_key_check')).toEqual([])
  })
})
