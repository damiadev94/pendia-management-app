import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenedDatabase } from '../db/client'
import { inbox } from '../db/schema'
import { openTestDatabase } from '../db/testing'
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
  opened.sqlite.close()
})

function newTask(title: string, projectId: number | null = null): number {
  return createTask(opened.db, { projectId, title }).id
}

function expectDomainError(action: () => unknown, code: DomainError['code']): void {
  try {
    action()
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError)
    expect((error as DomainError).code).toBe(code)
    return
  }
  throw new Error(`Expected DomainError ${code}`)
}

describe('createTask', () => {
  it('appends to the end of its project', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const first = createTask(opened.db, { projectId: project.id, title: 'Wireframe' })
    const second = createTask(opened.db, { projectId: project.id, title: 'Textos' })
    const loose = createTask(opened.db, { projectId: null, title: 'Pagar internet' })

    expect([first.position, second.position]).toEqual([0, 1])
    expect(loose.position).toBe(0) // loose tasks have their own order
  })

  it('fails for a project that does not exist', () => {
    expectDomainError(() => createTask(opened.db, { projectId: 999, title: 'X' }), 'NOT_FOUND')
  })
})

describe('R2: at most three top tasks per day', () => {
  it('rejects a fourth one with "Ya elegiste tres"', () => {
    const ids = ['A', 'B', 'C', 'D'].map((title) => newTask(title))
    ids.slice(0, 3).forEach((id) => setTaskTop(opened.db, id, TODAY))

    expect(() => setTaskTop(opened.db, ids[3] as number, TODAY)).toThrow('Ya elegiste tres')
    expectDomainError(() => setTaskTop(opened.db, ids[3] as number, TODAY), 'TOP_LIMIT_REACHED')
  })

  it('counts done top tasks too', () => {
    const ids = ['A', 'B', 'C', 'D'].map((title) => newTask(title))
    ids.slice(0, 3).forEach((id) => setTaskTop(opened.db, id, TODAY))
    completeTask(opened.db, ids[0] as number, NOW)

    expectDomainError(() => setTaskTop(opened.db, ids[3] as number, TODAY), 'TOP_LIMIT_REACHED')
  })

  it('counts each day separately', () => {
    const ids = ['A', 'B', 'C', 'D'].map((title) => newTask(title))
    ids.slice(0, 3).forEach((id) => setTaskTop(opened.db, id, TODAY))

    const tomorrowTop = setTaskTop(opened.db, ids[3] as number, TOMORROW)
    expect(tomorrowTop).toMatchObject({ isTop: true, plannedFor: TOMORROW })
  })

  it('lets a top task be marked again without counting itself', () => {
    const ids = ['A', 'B', 'C'].map((title) => newTask(title))
    ids.forEach((id) => setTaskTop(opened.db, id, TODAY))

    expect(setTaskTop(opened.db, ids[2] as number, TODAY).isTop).toBe(true)
  })

  it('frees a slot when a priority is cleared', () => {
    const ids = ['A', 'B', 'C', 'D'].map((title) => newTask(title))
    ids.slice(0, 3).forEach((id) => setTaskTop(opened.db, id, TODAY))
    const cleared = clearTaskTop(opened.db, ids[0] as number)

    expect(cleared).toMatchObject({ isTop: false, plannedFor: TODAY })
    expect(setTaskTop(opened.db, ids[3] as number, TODAY).isTop).toBe(true)
  })

  it('drops the priority when the task moves to another day', () => {
    const id = newTask('A')
    setTaskTop(opened.db, id, TODAY)

    expect(planTask(opened.db, id, TOMORROW)).toMatchObject({ plannedFor: TOMORROW, isTop: false })
  })

  it('keeps the priority when planned again for the same day', () => {
    const id = newTask('A')
    setTaskTop(opened.db, id, TODAY)

    expect(planTask(opened.db, id, TODAY).isTop).toBe(true)
  })

  it('unplanning also drops the priority', () => {
    const id = newTask('A')
    setTaskTop(opened.db, id, TODAY)

    expect(planTask(opened.db, id, null)).toMatchObject({ plannedFor: null, isTop: false })
  })
})

describe('R3: next action is the first pending task by position', () => {
  it('moves to the following task when the first is completed, and back when reopened', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const first = newTask('Comprar pintura', project.id)
    const second = newTask('Pintar', project.id)

    expect(getProjectDetail(opened.db, project.id).nextActionId).toBe(first)
    completeTask(opened.db, first, NOW)
    expect(getProjectDetail(opened.db, project.id).nextActionId).toBe(second)
    reopenTask(opened.db, first)
    expect(getProjectDetail(opened.db, project.id).nextActionId).toBe(first)
  })

  it('follows a reorder', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const first = newTask('A', project.id)
    const second = newTask('B', project.id)

    moveTask(opened.db, second, 'up')

    expect(getProjectDetail(opened.db, project.id).nextActionId).toBe(second)
    expect(getProjectDetail(opened.db, project.id).pendingTasks.map((t) => t.id)).toEqual([
      second,
      first
    ])
  })
})

describe('moveTask', () => {
  it('does nothing at the edges', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const first = newTask('A', project.id)
    const second = newTask('B', project.id)

    expect(moveTask(opened.db, first, 'up').map((t) => t.id)).toEqual([first, second])
    expect(moveTask(opened.db, second, 'down').map((t) => t.id)).toEqual([first, second])
  })

  it('skips done tasks and renumbers positions without repeats', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a, b, c] = ['A', 'B', 'C'].map((title) => newTask(title, project.id)) as [
      number,
      number,
      number
    ]
    completeTask(opened.db, b, NOW)

    const order = moveTask(opened.db, c, 'up')

    expect(order.map((t) => t.id)).toEqual([c, a])
    expect(order.map((t) => t.position)).toEqual([0, 1])
  })

  it('refuses to move a done task', () => {
    const id = newTask('A')
    completeTask(opened.db, id, NOW)
    expectDomainError(() => moveTask(opened.db, id, 'up'), 'TASK_ALREADY_DONE')
  })
})

describe('reorderTasks', () => {
  it('applies the full new order', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a, b, c] = ['A', 'B', 'C'].map((title) => newTask(title, project.id)) as [
      number,
      number,
      number
    ]

    expect(reorderTasks(opened.db, project.id, null, [c, a, b]).map((t) => t.id)).toEqual([c, a, b])
  })

  it('rejects a stale list and changes nothing', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a, b] = ['A', 'B'].map((title) => newTask(title, project.id)) as [number, number]
    newTask('C, added meanwhile', project.id)

    expectDomainError(() => reorderTasks(opened.db, project.id, null, [b, a]), 'STALE_ORDER')
    expect(getProjectDetail(opened.db, project.id).pendingTasks.map((t) => t.title)).toEqual([
      'A',
      'B',
      'C, added meanwhile'
    ])
  })

  it('rejects duplicated ids', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const [a] = ['A', 'B'].map((title) => newTask(title, project.id)) as [number, number]
    expectDomainError(() => reorderTasks(opened.db, project.id, null, [a, a]), 'STALE_ORDER')
  })
})

describe('updateTask and deleteTask', () => {
  it('updates fields', () => {
    const id = newTask('A')
    expect(updateTask(opened.db, id, { title: 'B', estimatedMinutes: 30 })).toMatchObject({
      title: 'B',
      estimatedMinutes: 30
    })
  })

  it('keeps the inbox note when its task is deleted (R6: the original text is never lost)', () => {
    const id = newTask('Llamar a Ana')
    opened.db.insert(inbox).values({ rawText: 'llamar a ana mañana', taskId: id }).run()

    deleteTask(opened.db, id, NOW)

    expect(opened.db.select().from(inbox).all()).toMatchObject([
      { rawText: 'llamar a ana mañana', taskId: null }
    ])
  })

  it('reports a missing task', () => {
    expectDomainError(() => deleteTask(opened.db, 999, NOW), 'NOT_FOUND')
    expectDomainError(() => completeTask(opened.db, 999, NOW), 'NOT_FOUND')
  })
})
