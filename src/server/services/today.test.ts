import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { settings } from '../db/schema'
import { inOrder, openTestDatabase, type OpenedDatabase } from '../db/testing'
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
  opened.close()
})

async function task(
  title: string,
  options: {
    projectId?: number | null
    minutes?: number
    plannedFor?: string
    dueDate?: string
  } = {}
): Promise<number> {
  return (
    await createTask(opened.db, {
      projectId: options.projectId ?? null,
      title,
      estimatedMinutes: options.minutes ?? null,
      plannedFor: options.plannedFor ?? null,
      dueDate: options.dueDate ?? null
    })
  ).id
}

describe('R7: planned load against capacity', () => {
  it('adds planned minutes by group; "Otras" is propio plus loose tasks', async () => {
    const work = (await createProject(opened.db, { type: 'trabajo', name: 'Landing' })).id
    const study = (
      await createProject(opened.db, {
        type: 'estudio',
        name: 'Inglés',
        purpose: 'Viajar'
      })
    ).id
    const own = (await createProject(opened.db, { type: 'propio', name: 'Casa' })).id
    await task('A', { projectId: work, minutes: 120, plannedFor: TODAY })
    await task('B', { projectId: work, minutes: 45, plannedFor: TODAY })
    await task('C', { projectId: study, minutes: 60, plannedFor: TODAY })
    await task('D', { projectId: own, minutes: 20, plannedFor: TODAY })
    await task('E', { minutes: 10, plannedFor: TODAY })
    await task('Sin duración', { plannedFor: TODAY })
    await task('Mañana', { projectId: work, minutes: 300, plannedFor: TOMORROW })

    const { load } = await getToday(opened.db, TODAY)

    expect(load).toEqual({
      capacityMinutes: 360,
      plannedMinutes: 255,
      byGroup: { trabajo: 165, estudio: 60, otras: 30 },
      unestimatedCount: 1,
      overMinutes: 0
    })
  })

  it('shows how far over capacity, and done tasks still count', async () => {
    await opened.db.update(settings).set({ dailyCapacityMinutes: 60 }).run()
    const done = await task('A', { minutes: 90, plannedFor: TODAY })
    await task('B', { minutes: 15, plannedFor: TODAY })
    await completeTask(opened.db, done, NOW)

    expect((await getToday(opened.db, TODAY)).load).toMatchObject({
      plannedMinutes: 105,
      overMinutes: 45
    })
  })
})

describe('Las tres y Si queda tiempo', () => {
  it('splits today by priority and keeps done top tasks in place', async () => {
    const a = await task('A', { plannedFor: TODAY })
    const b = await task('B', { plannedFor: TODAY })
    await task('C', { plannedFor: TODAY })
    await setTaskTop(opened.db, a, TODAY)
    await setTaskTop(opened.db, b, TODAY)
    await completeTask(opened.db, a, NOW)

    const view = await getToday(opened.db, TODAY)

    expect(view.top.map((t) => t.title)).toEqual(['A', 'B'])
    expect(view.top[0]?.doneAt).not.toBeNull()
    expect(view.others.map((t) => t.title)).toEqual(['C'])
  })

  it('includes the project of each task', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    await task('Pintar', { projectId: project.id, plannedFor: TODAY })

    expect((await getToday(opened.db, TODAY)).others[0]?.project).toEqual({
      id: project.id,
      name: 'Casa',
      type: 'propio'
    })
  })
})

describe('R8: what was planned and not done waits for a decision', () => {
  it('lists earlier pending tasks without moving them', async () => {
    const left = await task('Llamar a Ana', { plannedFor: YESTERDAY })
    const done = await task('Hecha', { plannedFor: YESTERDAY })
    await completeTask(opened.db, done, NOW)
    await task('De hoy', { plannedFor: TODAY })

    const view = await getToday(opened.db, TODAY)

    expect(view.leftover.map((t) => t.title)).toEqual(['Llamar a Ana'])
    expect(view.leftover[0]?.plannedFor).toBe(YESTERDAY) // not moved
    expect(view.others.map((t) => t.title)).toEqual(['De hoy'])

    await planTask(opened.db, left, TODAY)
    expect((await getToday(opened.db, TODAY)).leftover).toEqual([])
  })

  it('a top task left from yesterday does not take a slot today', async () => {
    const old = await task('Vieja', { plannedFor: YESTERDAY })
    await setTaskTop(opened.db, old, YESTERDAY)
    const ids = await inOrder(
      ['A', 'B', 'C'],
      async (title) => await task(title, { plannedFor: TODAY })
    )
    await inOrder(ids, async (id) => await setTaskTop(opened.db, id, TODAY))

    expect((await getToday(opened.db, TODAY)).top).toHaveLength(3)
    expect((await getToday(opened.db, TODAY)).leftover.map((t) => t.title)).toEqual(['Vieja'])
  })
})

describe('listTodayCandidates', () => {
  it('offers the next action of each active project and loose tasks, not what is already today', async () => {
    const landing = (await createProject(opened.db, { type: 'trabajo', name: 'Landing' })).id
    const casa = (await createProject(opened.db, { type: 'propio', name: 'Casa' })).id
    const paused = (await createProject(opened.db, { type: 'propio', name: 'Pausado' })).id
    await task('Wireframe', { projectId: landing })
    await task('Textos', { projectId: landing })
    await task('Pintar', { projectId: casa, plannedFor: TODAY })
    await task('No aparece', { projectId: paused })
    await setProjectStatus(opened.db, paused, 'pausado')
    await task('Pagar internet')
    await task('Mañana suelta', { plannedFor: TOMORROW })

    const titles = (await listTodayCandidates(opened.db, TODAY)).map((t) => t.title)

    expect(titles).toEqual(['Wireframe', 'Pagar internet', 'Mañana suelta'])
  })
})

describe('Vence pronto and Sin próxima acción', () => {
  it('lists pending tasks and active projects due within 7 days or overdue, soonest first', async () => {
    const project = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    await updateProject(opened.db, project.id, { dueDate: '2027-01-01' })
    await task('Atrasada', { projectId: project.id, dueDate: '2026-12-20' })
    await task('En 8 días', { dueDate: '2027-01-02' })
    const done = await task('Hecha', { dueDate: '2026-12-26' })
    await completeTask(opened.db, done, NOW)

    expect((await getToday(opened.db, TODAY)).dueSoon).toEqual([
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

  it('lists active projects without a next action (R4)', async () => {
    await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const withTask = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    await task('Wireframe', { projectId: withTask.id })

    expect((await getToday(opened.db, TODAY)).missingNextAction.map((p) => p.name)).toEqual([
      'Casa'
    ])
  })
})
