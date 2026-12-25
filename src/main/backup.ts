import { existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type Database from 'better-sqlite3'

// Backups are taken with SQLite's online backup API (db.backup), never by copying the .db file:
// a raw copy of an open WAL database can be inconsistent.

export const DAILY_PREFIX = 'diaria-'
export const PRE_MIGRATION_PREFIX = 'antes-de-migrar-'
export const BACKUPS_TO_KEEP = 14

const BACKUP_EXTENSION = '.db'
const DAILY_PATTERN = /^diaria-(\d{4}-\d{2}-\d{2})\.db$/

export type DailyBackupResult =
  { status: 'created'; filePath: string } | { status: 'already-exists'; filePath: string }

/** Creates today's backup if it does not exist yet, then keeps only the newest ones. */
export async function createDailyBackup(
  sqlite: Database.Database,
  backupsDirectory: string,
  today: string
): Promise<DailyBackupResult> {
  const filePath = join(backupsDirectory, `${DAILY_PREFIX}${today}${BACKUP_EXTENSION}`)
  if (existsSync(filePath)) {
    return { status: 'already-exists', filePath }
  }
  await writeBackup(sqlite, filePath)
  pruneBackups(backupsDirectory, DAILY_PREFIX, BACKUPS_TO_KEEP)
  return { status: 'created', filePath }
}

/** Copy taken right before running pending migrations. Name includes time: several can happen per day. */
export async function createPreMigrationBackup(
  sqlite: Database.Database,
  backupsDirectory: string,
  stamp: string
): Promise<string> {
  const filePath = join(backupsDirectory, `${PRE_MIGRATION_PREFIX}${stamp}${BACKUP_EXTENSION}`)
  await writeBackup(sqlite, filePath)
  pruneBackups(backupsDirectory, PRE_MIGRATION_PREFIX, BACKUPS_TO_KEEP)
  return filePath
}

/** Deletes the oldest backups with this prefix, keeping `keep`. Names sort chronologically. */
export function pruneBackups(backupsDirectory: string, prefix: string, keep: number): string[] {
  const backups = listBackups(backupsDirectory, prefix)
  const toDelete = backups.slice(0, Math.max(0, backups.length - keep))
  for (const fileName of toDelete) {
    rmSync(join(backupsDirectory, fileName))
  }
  return toDelete
}

/** Day of the newest daily backup, or null. */
export function findLatestDailyBackupDay(backupsDirectory: string): string | null {
  const newest = listBackups(backupsDirectory, DAILY_PREFIX).at(-1)
  if (!newest) return null
  return DAILY_PATTERN.exec(newest)?.[1] ?? null
}

/** Human message for a failed daily backup: what happened and what to do (DESIGN.md §8). */
export function describeBackupError(error: unknown): string {
  const code = getErrorCode(error)
  if (code === 'ENOSPC' || code === 'SQLITE_FULL') {
    return 'No pude guardar la copia de hoy: el disco está lleno. Liberá espacio y volvé a intentar.'
  }
  if (code === 'EACCES' || code === 'EPERM' || code === 'SQLITE_CANTOPEN') {
    return 'No pude guardar la copia de hoy: no tengo permiso para escribir en la carpeta de copias. Mové la app a una carpeta tuya y volvé a abrirla.'
  }
  const detail = error instanceof Error ? error.message : String(error)
  return `No pude guardar la copia de hoy (${detail}). Cerrá y volvé a abrir la app; si sigue, revisá la carpeta de copias.`
}

function listBackups(backupsDirectory: string, prefix: string): string[] {
  if (!existsSync(backupsDirectory)) return []
  return readdirSync(backupsDirectory)
    .filter((name) => name.startsWith(prefix) && name.endsWith(BACKUP_EXTENSION))
    .sort()
}

// Writes to a temporary file and renames on success, so a failed backup never leaves
// a half-written file that looks valid.
async function writeBackup(sqlite: Database.Database, filePath: string): Promise<void> {
  mkdirSync(dirname(filePath), { recursive: true })
  const temporaryPath = `${filePath}.tmp`
  try {
    await sqlite.backup(temporaryPath)
    renameSync(temporaryPath, filePath)
  } catch (error) {
    rmSync(temporaryPath, { force: true })
    throw error
  }
}

function getErrorCode(error: unknown): string | undefined {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown }
    return typeof code === 'string' ? code : undefined
  }
  return undefined
}
