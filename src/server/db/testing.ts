import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createClient, type Client } from '@libsql/client'
import { createDatabase, type AppDatabase } from './client'
import { migrateDatabase } from './migrate'

// Test-only helpers.

export interface OpenedDatabase {
  client: Client
  db: AppDatabase
  close: () => void
}

/**
 * A throwaway database with the real migrations. A file, not ':memory:': libSQL opens a
 * second connection for transactions, and an in-memory database would look empty from it.
 */
export async function openTestDatabase(): Promise<OpenedDatabase> {
  const directory = mkdtempSync(join(tmpdir(), 'pendia-test-'))
  const client = createClient({ url: `file:${join(directory, 'pendia.db')}` })
  await migrateDatabase(client, resolve('src/server/db/migrations'))
  return {
    client,
    db: createDatabase(client),
    close: () => {
      client.close()
      rmSync(directory, { recursive: true, force: true })
    }
  }
}

/** Like map, but each step waits for the one before: tests depend on the order of writes. */
export async function inOrder<T, R>(
  items: readonly T[],
  step: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = []
  for (const [index, item] of items.entries()) results.push(await step(item, index))
  return results
}
