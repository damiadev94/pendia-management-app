import { afterEach, beforeEach, expect, it } from 'vitest'
import { openTestDatabase, type OpenedDatabase } from '../db/testing'
import { createProject } from './projects'
import { search } from './search'
import { completeTask, createTask } from './tasks'

let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

it('finds projects and tasks ignoring case and accents, pending tasks first', async () => {
  const ingles = await createProject(opened.db, {
    type: 'estudio',
    name: 'Inglés B2',
    purpose: 'Viajar'
  })
  await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
  const done = await createTask(opened.db, {
    projectId: ingles.id,
    title: 'Repasar inglés unidad 1'
  })
  await completeTask(opened.db, done.id, new Date())
  await createTask(opened.db, { projectId: ingles.id, title: 'Inglés: unidad 2' })
  await createTask(opened.db, { projectId: null, title: 'Comprar libro de INGLES' })

  const results = await search(opened.db, 'ingles')
  expect(results.projects.map((project) => project.name)).toEqual(['Inglés B2'])
  expect(results.tasks.map((task) => [task.title, task.done])).toEqual([
    ['Inglés: unidad 2', false],
    ['Comprar libro de INGLES', false],
    ['Repasar inglés unidad 1', true]
  ])
  expect(results.tasks[0]?.project).toEqual({ id: ingles.id, name: 'Inglés B2', type: 'estudio' })
  expect(results.tasks[1]?.project).toBeNull()
})

it('every word must match; empty query finds nothing', async () => {
  await createTask(opened.db, { projectId: null, title: 'Llamar a Ana por el presupuesto' })
  expect((await search(opened.db, 'ana presu')).tasks).toHaveLength(1)
  expect((await search(opened.db, 'ana juan')).tasks).toHaveLength(0)
  expect(await search(opened.db, '   ')).toEqual({ projects: [], tasks: [] })
})
