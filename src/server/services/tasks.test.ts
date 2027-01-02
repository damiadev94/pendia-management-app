import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { inbox } from '../db/schema'
import { inOrder, openTestDatabase, type OpenedDatabase } from '../db/testing'
import { DomainError } from './errors'
import { createProject, getProjectDetail } from './projects'
import {
  clearTaskTop,
  completeTask,
  createTask,
  deleteTask,
  moveTask,
  planTask,
  reopenTask,
  reorderTasks,
  setTaskTop,
  updateTask
} from './tasks'

const TODAY = '2026-12-25'
const TOMORROW = '2026-12-26'
const NOW = new Date(2026, 11, 25, 10, 0)

let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

async function newTask(title: string, projectId: number | null = null): Promise<number> {
  return (await createTask(opened.db, { projectId, title })).id
}

async function expectDomainError(
  action: () => Promise<unknown>,
  code: DomainError['code']
): Promise<void> {
  try {
    await action()
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError)
    expect((error as DomainError).code).toBe(code)
    return
  }
  throw new Error(`Expected DomainError ${code}`)
}

describe('createTask', () => {
  it('appends to the end of its project', async () => {
    const project = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const first = await createTask(opened.db, { projectId: project.id, title: 'Wireframe' })
    const second = await createTask(opened.db, { projectId: project.id, title: 'Textos' })
    const loose = await createTask(opened.db, { projectId: null, title: 'Pagar internet' })

    expect([first.position, second.position]).toEqual([0, 1])
    expect(loose.position).toBe(0) // loose tasks have their own order
  })

  it('fails for a project that does not exist', async () => {
    await expectDomainError(
      async () => await createTask(opened.db, { projectId: 999, title: 'X' }),
      'NOT_FOUND'
    )
  })
})

describe('R2: at most three top tasks per day', () => {
  it('rejects a fourth one with "Ya elegiste tres"', async () => {
    const ids = await inOrder(['A', 'B', 'C', 'D'], async (title) => await newTask(title))
    await inOrder(ids.slice(0, 3), async (id) => await setTaskTop(opened.db, id, TODAY))

    await expect(async () => await setTaskTop(opened.db, ids[3] as number, TODAY)).rejects.toThrow(
      'Ya elegiste tres'
    )
    await expectDomainError(
      async () => await setTaskTop(opened.db, ids[3] as number, TODAY),
      'TOP_LIMIT_REACHED'
    )
  })

  it('counts done top tasks too', async () => {
    const ids = await inOrder(['A', 'B', 'C', 'D'], async (title) => await newTask(title))
    await inOrder(ids.slice(0, 3), async (id) => await setTaskTop(opened.db, id, TODAY))
    await completeTask(opened.db, ids[0] as number, NOW)

    await expectDomainError(
      async () => await setTaskTop(opened.db, ids[3] as number, TODAY),
      'TOP_LIMIT_REACHED'
    )
  })

  it('counts each day separately', async () => {
    const ids = await inOrder(['A', 'B', 'C', 'D'], async (title) => await newTask(title))
    await inOrder(ids.slice(0, 3), async (id) => await setTaskTop(opened.db, id, TODAY))

    const tomorrowTop = await setTaskTop(opened.db, ids[3] as number, TOMORROW)
    expect(tomorrowTop).toMatchObject({ isTop: true, plannedFor: TOMORROW })
  })

  it('lets a top task be marked again without counting itself', async () => {
    const ids = await inOrder(['A', 'B', 'C'], async (title) => await newTask(title))
    await inOrder(ids, async (id) => await setTaskTop(opened.db, id, TODAY))

    expect((await setTaskTop(opened.db, ids[2] as number, TODAY)).isTop).toBe(true)
  })

  it('frees a slot when a priority is cleared', async () => {
    const ids = await inOrder(['A', 'B', 'C', 'D'], async (title) => await newTask(title))
    await inOrder(ids.slice(0, 3), async (id) => await setTaskTop(opened.db, id, TODAY))
    const cleared = await clearTaskTop(opened.db, ids[0] as number)

    expect(cleared).toMatchObject({ isTop: false, plannedFor: TODAY })
    expect((await setTaskTop(opened.db, ids[3] as number, TODAY)).isTop).toBe(true)
  })

  it('drops the priority when the task moves to another day', async () => {
    const id = await newTask('A')
    await setTaskTop(opened.db, id, TODAY)

    expect(await planTask(opened.db, id, TOMORROW)).toMatchObject({
      plannedFor: TOMORROW,
      isTop: false
    })
  })

  it('keeps the priority when planned again for the same day', async () => {
    const id = await newTask('A')
    await setTaskTop(opened.db, id, TODAY)

    expect((await planTask(opened.db, id, TODAY)).isTop).toBe(true)
  })

  it('unplanning also drops the priority', async () => {
    const id = await newTask('A')
    await setTaskTop(opened.db, id, TODAY)

    expect(await planTask(opened.db, id, null)).toMatchObject({ plannedFor: null, isTop: false })
  })
})

describe('R3: next action is the first pending task by position', () => {
  it('moves to the following task when the first is completed, and back when reopened', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const first = await newTask('Comprar pintura', project.id)
    const second = await newTask('Pintar', project.id)

    expect((await getProjectDetail(opened.db, project.id)).nextActionId).toBe(first)
    await completeTask(opened.db, first, NOW)
    expect((await getProjectDetail(opened.db, project.id)).nextActionId).toBe(second)
    await reopenTask(opened.db, first)
    expect((await getProjectDetail(opened.db, project.id)).nextActionId).toBe(first)
  })

  it('follows a reorder', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const first = await newTask('A', project.id)
    const second = await newTask('B', project.id)

    await moveTask(opened.db, second, 'up')

    expect((await getProjectDetail(opened.db, project.id)).nextActionId).toBe(second)
    expect((await getProjectDetail(opened.db, project.id)).pendingTasks.map((t) => t.id)).toEqual([
      second,
      first
    ])
  })
})

describe('moveTask', () => {
  it('does nothing at the edges', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const first = await newTask('A', project.id)
    const second = await newTask('B', project.id)

    expect((await moveTask(opened.db, first, 'up')).map((t) => t.id)).toEqual([first, second])
    expect((await moveTask(opened.db, second, 'down')).map((t) => t.id)).toEqual([first, second])
  })

  it('skips done tasks and renumbers positions without repeats', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a, b, c] = (await inOrder(
      ['A', 'B', 'C'],
      async (title) => await newTask(title, project.id)
    )) as [number, number, number]
    await completeTask(opened.db, b, NOW)

    const order = await moveTask(opened.db, c, 'up')

    expect(order.map((t) => t.id)).toEqual([c, a])
    expect(order.map((t) => t.position)).toEqual([0, 1])
  })

  it('refuses to move a done task', async () => {
    const id = await newTask('A')
    await completeTask(opened.db, id, NOW)
    await expectDomainError(async () => await moveTask(opened.db, id, 'up'), 'TASK_ALREADY_DONE')
  })
})

describe('reorderTasks', () => {
  it('applies the full new order', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a, b, c] = (await inOrder(
      ['A', 'B', 'C'],
      async (title) => await newTask(title, project.id)
    )) as [number, number, number]

    expect((await reorderTasks(opened.db, project.id, null, [c, a, b])).map((t) => t.id)).toEqual([
      c,
      a,
      b
    ])
  })

  it('rejects a stale list and changes nothing', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a, b] = (await inOrder(
      ['A', 'B'],
      async (title) => await newTask(title, project.id)
    )) as [number, number]
    await newTask('C, added meanwhile', project.id)

    await expectDomainError(
      async () => await reorderTasks(opened.db, project.id, null, [b, a]),
      'STALE_ORDER'
    )
    expect(
      (await getProjectDetail(opened.db, project.id)).pendingTasks.map((t) => t.title)
    ).toEqual(['A', 'B', 'C, added meanwhile'])
  })

  it('rejects duplicated ids', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a] = (await inOrder(['A', 'B'], async (title) => await newTask(title, project.id))) as [
      number,
      number
    ]
    await expectDomainError(
      async () => await reorderTasks(opened.db, project.id, null, [a, a]),
      'STALE_ORDER'
    )
  })
})

describe('updateTask and deleteTask', () => {
  it('updates fields', async () => {
    const id = await newTask('A')
    expect(await updateTask(opened.db, id, { title: 'B', estimatedMinutes: 30 })).toMatchObject({
      title: 'B',
      estimatedMinutes: 30
    })
  })

  it('keeps the inbox note when its task is deleted (R6: the original text is never lost)', async () => {
    const id = await newTask('Llamar a Ana')
    await opened.db.insert(inbox).values({ rawText: 'llamar a ana mañana', taskId: id }).run()

    await deleteTask(opened.db, id, NOW)

    expect(await opened.db.select().from(inbox).all()).toMatchObject([
      { rawText: 'llamar a ana mañana', taskId: null }
    ])
  })

  it('reports a missing task', async () => {
    await expectDomainError(async () => await deleteTask(opened.db, 999, NOW), 'NOT_FOUND')
    await expectDomainError(async () => await completeTask(opened.db, 999, NOW), 'NOT_FOUND')
  })
})
