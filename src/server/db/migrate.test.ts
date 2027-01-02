import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { migrateDatabase } from './migrate'
import { openTestDatabase, type OpenedDatabase } from './testing'

const migrationsFolder = resolve('src/server/db/migrations')
let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

describe('migrateDatabase', () => {
  it('creates the tables and the settings row, and can run again without touching data', async () => {
    const { client } = opened
    await client.execute(
      `INSERT INTO projects (type, name, created_at) VALUES ('trabajo', 'Landing', 0)`
    )

    await migrateDatabase(client, migrationsFolder)

    expect((await client.execute('SELECT name FROM projects')).rows).toMatchObject([
      { name: 'Landing' }
    ])
    expect((await client.execute('SELECT * FROM settings')).rows).toMatchObject([
      { id: 1, daily_capacity_minutes: 360, theme: 'vivo' }
    ])
  })

  it('enforces foreign keys: deleting a project deletes its tasks (R5 cascade)', async () => {
    const { client } = opened
    await client.execute(
      `INSERT INTO projects (id, type, name, created_at) VALUES (1, 'propio', 'Casa', 0)`
    )
    await client.execute(
      `INSERT INTO tasks (project_id, title, created_at) VALUES (1, 'Pintar', 0)`
    )

    await client.execute('DELETE FROM projects WHERE id = 1')

    expect((await client.execute('SELECT * FROM tasks')).rows).toHaveLength(0)
  })

  it('no migration rebuilds a table: dropping the old one would cascade into its tasks', () => {
    for (const file of readdirSync(migrationsFolder).filter((name) => name.endsWith('.sql'))) {
      expect(readFileSync(join(migrationsFolder, file), 'utf8'), file).not.toMatch(/DROP TABLE/i)
    }
  })
})
