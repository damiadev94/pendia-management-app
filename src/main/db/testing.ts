import { resolve } from 'node:path'
import { openDatabase, type OpenedDatabase } from './client'

// Test-only helper: an in-memory database with the real migrations applied.
export async function openTestDatabase(): Promise<OpenedDatabase> {
  return openDatabase({
    filePath: ':memory:',
    migrationsFolder: resolve('src/main/db/migrations'),
    backupsDirectory: resolve('unused-backups'),
    now: new Date()
  })
}
