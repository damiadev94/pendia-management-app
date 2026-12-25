import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenedDatabase } from '../db/client'
import { settings } from '../db/schema'
import { openTestDatabase } from '../db/testing'
import { createProject, setProjectStatus, updateProject } from './projects'
import { completeTask, createTask, planTask, setTaskTop } from './tasks'
import { getToday, listTodayCandidates } from './today'

const TODAY = '2026-12-25'
const YESTERDAY = '2026-12-24'
const TOMORROW = '2026-12-26'
const NOW = new Date(2026, 11, 25, 10, 0)

let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.sqlite.close()
})

function task(
  title: string,
  options: {
    projectId?: number | null
    minutes?: number
    plannedFor?: string
    dueDate?: string
  } = {}
): number {
  return createTask(opened.db, {
    projectId: options.projectId ?? null,
    title,
    estimatedMinutes: options.minutes ?? null,
    plannedFor: options.plannedFor ?? null,
    dueDate: options.dueDate ?? null
  }).id
}

describe('R7: planned load against capacity', () => {
  it('adds planned minutes by group; "Otras" is propio plus loose tasks', () => {
    const work = createProject(opened.db, { type: 'trabajo', name: 'Landing' }).id
    const study = createProject(opened.db, {
      type: 'estudio',
      name: 'Inglés',
      purpose: 'Viajar'
    }).id
    const own = createProject(opened.db, { type: 'propio', name: 'Casa' }).id
    task('A', { projectId: work, minutes: 120, plannedFor: TODAY })
    task('B', { projectId: work, minutes: 45, plannedFor: TODAY })
    task('C', { projectId: study, minutes: 60, plannedFor: TODAY })
    task('D', { projectId: own, minutes: 20, plannedFor: TODAY })
    task('E', { minutes: 10, plannedFor: TODAY })
    task('Sin duración', { plannedFor: TODAY })
    task('Mañana', { projectId: work, minutes: 300, plannedFor: TOMORROW })

    const { load } = getToday(opened.db, TODAY)

    expect(load).toEqual({
      capacityMinutes: 360,
      plannedMinutes: 255,
      byGroup: { trabajo: 165, estudio: 60, otras: 30 },
      unestimatedCount: 1,
      overMinutes: 0
    })
  })

  it('shows how far over capacity, and done tasks still count', () => {
    opened.db.update(settings).set({ dailyCapacityMinutes: 60 }).run()
    const done = task('A', { minutes: 90, plannedFor: TODAY })
    task('B', { minutes: 15, plannedFor: TODAY })
    completeTask(opened.db, done, NOW)

    expect(getToday(opened.db, TODAY).load).toMatchObject({ plannedMinutes: 105, overMinutes: 45 })
  })
})

describe('Las tres y Si queda tiempo', () => {
  it('splits today by priority and keeps done top tasks in place', () => {
    const a = task('A', { plannedFor: TODAY })
    const b = task('B', { plannedFor: TODAY })
    task('C', { plannedFor: TODAY })
    setTaskTop(opened.db, a, TODAY)
    setTaskTop(opened.db, b, TODAY)
    completeTask(opened.db, a, NOW)

    const view = getToday(opened.db, TODAY)

    expect(view.top.map((t) => t.title)).toEqual(['A', 'B'])
    expect(view.top[0]?.doneAt).not.toBeNull()
    expect(view.others.map((t) => t.title)).toEqual(['C'])
  })

  it('includes the project of each task', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    task('Pintar', { projectId: project.id, plannedFor: TODAY })

    expect(getToday(opened.db, TODAY).others[0]?.project).toEqual({
      id: project.id,
      name: 'Casa',
      type: 'propio'
    })
  })
})

describe('R8: what was planned and not done waits for a decision', () => {
  it('lists earlier pending tasks without moving them', () => {
    const left = task('Llamar a Ana', { plannedFor: YESTERDAY })
    const done = task('Hecha', { plannedFor: YESTERDAY })
    completeTask(opened.db, done, NOW)
    task('De hoy', { plannedFor: TODAY })

    const view = getToday(opened.db, TODAY)

    expect(view.leftover.map((t) => t.title)).toEqual(['Llamar a Ana'])
    expect(view.leftover[0]?.plannedFor).toBe(YESTERDAY) // not moved
    expect(view.others.map((t) => t.title)).toEqual(['De hoy'])

    planTask(opened.db, left, TODAY)
    expect(getToday(opened.db, TODAY).leftover).toEqual([])
  })

  it('a top task left from yesterday does not take a slot today', () => {
    const old = task('Vieja', { plannedFor: YESTERDAY })
    setTaskTop(opened.db, old, YESTERDAY)
    const ids = ['A', 'B', 'C'].map((title) => task(title, { plannedFor: TODAY }))
    ids.forEach((id) => setTaskTop(opened.db, id, TODAY))

    expect(getToday(opened.db, TODAY).top).toHaveLength(3)
    expect(getToday(opened.db, TODAY).leftover.map((t) => t.title)).toEqual(['Vieja'])
  })
})

describe('listTodayCandidates', () => {
  it('offers the next action of each active project and loose tasks, not what is already today', () => {
    const landing = createProject(opened.db, { type: 'trabajo', name: 'Landing' }).id
    const casa = createProject(opened.db, { type: 'propio', name: 'Casa' }).id
    const paused = createProject(opened.db, { type: 'propio', name: 'Pausado' }).id
    task('Wireframe', { projectId: landing })
    task('Textos', { projectId: landing })
    task('Pintar', { projectId: casa, plannedFor: TODAY })
    task('No aparece', { projectId: paused })
    setProjectStatus(opened.db, paused, 'pausado')
    task('Pagar internet')
    task('Mañana suelta', { plannedFor: TOMORROW })

    const titles = listTodayCandidates(opened.db, TODAY).map((t) => t.title)

    expect(titles).toEqual(['Wireframe', 'Pagar internet', 'Mañana suelta'])
  })
})

describe('Vence pronto and Sin próxima acción', () => {
  it('lists pending tasks and active projects due within 7 days or overdue, soonest first', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    updateProject(opened.db, project.id, { dueDate: '2027-01-01' })
    task('Atrasada', { projectId: project.id, dueDate: '2026-12-20' })
    task('En 8 días', { dueDate: '2027-01-02' })
    const done = task('Hecha', { dueDate: '2026-12-26' })
    completeTask(opened.db, done, NOW)

    expect(getToday(opened.db, TODAY).dueSoon).toEqual([
      {
        kind: 'task',
        id: expect.any(Number),
        title: 'Atrasada',
        dueDate: '2026-12-20',
        projectId: project.id
      },
      {
        kind: 'project',
        id: project.id,
        title: 'Landing',
        dueDate: '2027-01-01',
        projectId: project.id
      }
    ])
  })

  it('lists active projects without a next action (R4)', () => {
    createProject(opened.db, { type: 'propio', name: 'Casa' })
    const withTask = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    task('Wireframe', { projectId: withTask.id })

    expect(getToday(opened.db, TODAY).missingNextAction.map((p) => p.name)).toEqual(['Casa'])
  })
})
