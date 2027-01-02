import type { Client } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql'
import { migrate } from 'drizzle-orm/libsql/migrator'

/** Runs the pending migrations and makes sure the settings row exists. Safe to repeat. */
export async function migrateDatabase(client: Client, migrationsFolder: string): Promise<void> {
  await migrate(drizzle(client), { migrationsFolder })

  // Deleting a project relies on the cascade (R5): refuse to run on a database that ignores it.
  const pragma = await client.execute('PRAGMA foreign_keys')
  if (Number(pragma.rows[0]?.[0]) !== 1) {
    throw new Error('La base no aplica las claves foráneas (PRAGMA foreign_keys = 0).')
  }

  // Plain SQL: every column of the single row has a default.
  await client.execute('INSERT OR IGNORE INTO settings (id) VALUES (1)')
}
