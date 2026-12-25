import { afterEach, beforeEach, expect, it } from 'vitest'
import type { OpenedDatabase } from '../db/client'
import { openTestDatabase } from '../db/testing'
import { createProject } from './projects'
import { search } from './search'
import { completeTask, createTask } from './tasks'

let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.sqlite.close()
})

it('finds projects and tasks ignoring case and accents, pending tasks first', () => {
  const ingles = createProject(opened.db, { type: 'estudio', name: 'Inglés B2', purpose: 'Viajar' })
  createProject(opened.db, { type: 'trabajo', name: 'Landing' })
  const done = createTask(opened.db, { projectId: ingles.id, title: 'Repasar inglés unidad 1' })
  completeTask(opened.db, done.id, new Date())
  createTask(opened.db, { projectId: ingles.id, title: 'Inglés: unidad 2' })
  createTask(opened.db, { projectId: null, title: 'Comprar libro de INGLES' })

  const results = search(opened.db, 'ingles')
  expect(results.projects.map((project) => project.name)).toEqual(['Inglés B2'])
  expect(results.tasks.map((task) => [task.title, task.done])).toEqual([
    ['Inglés: unidad 2', false],
    ['Comprar libro de INGLES', false],
    ['Repasar inglés unidad 1', true]
  ])
  expect(results.tasks[0]?.project).toEqual({ id: ingles.id, name: 'Inglés B2', type: 'estudio' })
  expect(results.tasks[1]?.project).toBeNull()
})

it('every word must match; empty query finds nothing', () => {
  createTask(opened.db, { projectId: null, title: 'Llamar a Ana por el presupuesto' })
  expect(search(opened.db, 'ana presu').tasks).toHaveLength(1)
  expect(search(opened.db, 'ana juan').tasks).toHaveLength(0)
  expect(search(opened.db, '   ')).toEqual({ projects: [], tasks: [] })
})
