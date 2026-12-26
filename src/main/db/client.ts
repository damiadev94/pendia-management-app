import { existsSync, mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import Database from 'better-sqlite3'
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { readMigrationFiles } from 'drizzle-orm/migrator'
import { createPreMigrationBackup } from '../backup'
import * as schema from './schema'

export type AppDatabase = BetterSQLite3Database<typeof schema>
export type AppTransaction = Parameters<Parameters<AppDatabase['transaction']>[0]>[0]
/** Anything that can run queries: the database itself or an open transaction. */
export type DatabaseExecutor = AppDatabase | AppTransaction

export interface OpenDatabaseOptions {
  filePath: string
  migrationsFolder: string
  backupsDirectory: string
  /** Used to name the pre-migration backup. */
  now: Date
}

export interface OpenedDatabase {
  sqlite: Database.Database
  db: AppDatabase
  appliedMigrations: number
  preMigrationBackupPath: string | null
}

// Must match drizzle-orm's default migrations table.
const MIGRATIONS_TABLE = '__drizzle_migrations'

/**
 * Opens the database following CLAUDE.md "Base y copias":
 * WAL + foreign keys, backup if migrations are pending, migrate, ensure the settings row.
 * Throws if the pre-migration backup fails: migrating without a copy is not allowed.
 */
export async function openDatabase(options: OpenDatabaseOptions): Promise<OpenedDatabase> {
  const { filePath, migrationsFolder, backupsDirectory, now } = options
  const fileExisted = existsSync(filePath)
  mkdirSync(dirname(filePath), { recursive: true })

  const sqlite = new Database(filePath)
  try {
    sqlite.pragma('journal_mode = WAL')
    sqlite.pragma('synchronous = NORMAL')
    sqlite.pragma('foreign_keys = ON')

    const pendingMigrations = countPendingMigrations(sqlite, migrationsFolder)

    let preMigrationBackupPath: string | null = null
    if (pendingMigrations > 0 && fileExisted && hasAnyTable(sqlite)) {
      preMigrationBackupPath = await createPreMigrationBackup(
        sqlite,
        backupsDirectory,
        toBackupStamp(now)
      )
    }

    const db = drizzle(sqlite, { schema })
    if (pendingMigrations > 0) {
      migrate(db, { migrationsFolder })
    }
    ensureSettingsRow(sqlite)

    return { sqlite, db, appliedMigrations: pendingMigrations, preMigrationBackupPath }
  } catch (error) {
    sqlite.close()
    throw error
  }
}

/**
 * Mirrors drizzle's own rule: a migration is pending when its timestamp is newer
 * than the last one recorded. Needed to back up *before* drizzle touches anything.
 */
export function countPendingMigrations(
  sqlite: Database.Database,
  migrationsFolder: string
): number {
  const migrations = readMigrationFiles({ migrationsFolder })
  const tableExists = sqlite
    .prepare(`SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?`)
    .get(MIGRATIONS_TABLE)
  if (!tableExists) return migrations.length

  const last = sqlite
    .prepare(
      `SELECT created_at AS createdAt FROM ${MIGRATIONS_TABLE} ORDER BY created_at DESC LIMIT 1`
    )
    .get() as { createdAt: number | string } | undefined
  if (!last) return migrations.length

  const lastAppliedAt = Number(last.createdAt)
  return migrations.filter((migration) => migration.folderMillis > lastAppliedAt).length
}

function hasAnyTable(sqlite: Database.Database): boolean {
  const row = sqlite
    .prepare(
      `SELECT 1 FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' LIMIT 1`
    )
    .get()
  return row !== undefined
}

function ensureSettingsRow(sqlite: Database.Database): void {
  // Plain SQL: every other column takes the default the database itself has.
  sqlite.exec('INSERT OR IGNORE INTO settings (id) VALUES (1)')
}

// Local time, sortable: 2026-12-25-1352.
function toBackupStamp(now: Date): string {
  const pad = (value: number): string => String(value).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
}
