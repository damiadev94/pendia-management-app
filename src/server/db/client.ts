import type { Client, ResultSet } from '@libsql/client'
import { drizzle } from 'drizzle-orm/libsql/web'
import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core'
import * as schema from './schema'

/**
 * Anything that can run queries: the database or an open transaction. Services take this,
 * so rpc.ts can run a whole action (snapshot, change, undo entry) in a single transaction.
 */
export type AppDatabase = BaseSQLiteDatabase<'async', ResultSet, typeof schema>

/** The client comes from outside: HTTP on Vercel, a local file in development and tests. */
export function createDatabase(client: Client): AppDatabase {
  return drizzle(client, { schema })
}
