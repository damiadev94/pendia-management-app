import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { createClient } from '@libsql/client'
import type { Hono } from 'hono'
import { createApp } from './app'
import { createAuth, setAccount } from './auth'
import { createDatabase } from './db/client'
import { migrateDatabase } from './db/migrate'
import { LOCAL_ACCOUNT } from './local-account'

// Development and end-to-end tests: a database file on this computer, never Turso.

export async function createLocalApp(databasePath: string, origin: string): Promise<Hono> {
  const path = resolve(databasePath)
  mkdirSync(dirname(path), { recursive: true })
  const client = createClient({ url: `file:${path}` })
  await migrateDatabase(client, resolve('src/server/db/migrations'))
  const db = createDatabase(client)
  const auth = createAuth({
    db,
    secret: 'clave de desarrollo: no protege nada fuera de esta PC',
    origins: [origin]
  })
  const users = await client.execute('SELECT count(*) FROM auth_user')
  if (Number(users.rows[0]?.[0]) === 0) {
    await setAccount(auth, LOCAL_ACCOUNT.email, LOCAL_ACCOUNT.password)
  }
  return createApp({ db, auth, origins: [origin] })
}
