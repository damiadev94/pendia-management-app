import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyStagesSchema } from '@shared/schemas'
import type { OpenedDatabase } from '../db/client'
import { inbox, projects, tasks } from '../db/schema'
import { openTestDatabase } from '../db/testing'
import { DomainError } from './errors'
import { createProject, getProjectDetail, listProjects } from './projects'
import { copyStages, listStageSources } from './stages'
import {
  completeTask,
  createTask,
  deleteTask,
  moveTask,
  planTask,
  reopenTask,
  reorderTasks,
  setTaskKind,
  setTaskTop,
  updateTask
} from './tasks'
import { getToday, listTodayCandidates } from './today'
import { restoreSnapshot, scopeOfProject, scopeOfTask, takeSnapshot } from './undo'

const TODAY = '2026-12-25'
const NOW = new Date(2026, 11, 25, 10, 0)
const LATER = new Date(2026, 11, 25, 11, 0)

let opened: OpenedDatabase
let projectId: number

beforeEach(async () => {
  opened = await openTestDatabase()
  projectId = createProject(opened.db, { type: 'trabajo', name: 'Landing' }).id
})

afterEach(() => {
  opened.sqlite.close()
})

function paso(title: string, inProject: number | null = projectId): number {
  return createTask(opened.db, { projectId: inProject, title }).id
}

function stage(title: string, inProject: number = projectId): number {
  return createTask(opened.db, { projectId: inProject, kind: 'estadio', title }).id
}

function subtask(parentId: number, title: string, inProject: number = projectId): number {
  return createTask(opened.db, { projectId: inProject, parentId, title }).id
}

function doneAtOf(taskId: number): Date | null {
  const detail = getProjectDetail(opened.db, projectId)
  const all = [...detail.pendingTasks, ...detail.doneTasks].flatMap((item) => [
    item,
    ...item.subtasks
  ])
  const task = all.find((candidate) => candidate.id === taskId)
  if (!task) throw new Error(`Task ${taskId} not in project`)
  return task.doneAt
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

describe('creating estadios and subtasks (R10)', () => {
  it('orders subtasks among themselves, apart from the top-level list', () => {
    const first = paso('Pedir logo')
    const hero = stage('Diseñar Hero')
    const widths = subtask(hero, 'Revisar ancho de secciones')
    const mobile = subtask(hero, 'Probar en mobile')
    const footer = stage('Diseñar Footer')

    const { pendingTasks } = getProjectDetail(opened.db, projectId)
    expect(pendingTasks.map((task) => [task.id, task.position])).toEqual([
      [first, 0],
      [hero, 1],
      [footer, 2]
    ])
    expect(pendingTasks[1]?.subtasks.map((task) => [task.id, task.position])).toEqual([
      [widths, 0],
      [mobile, 1]
    ])
  })

  it('rejects an estadio outside a project, nested, planned or with a duration', () => {
    const hero = stage('Diseñar Hero')
    expectDomainError(
      () => createTask(opened.db, { projectId: null, kind: 'estadio', title: 'Suelto' }),
      'STAGE_RULE'
    )
    expectDomainError(
      () => createTask(opened.db, { projectId, kind: 'estadio', parentId: hero, title: 'Dentro' }),
      'STAGE_RULE'
    )
    expectDomainError(
      () => createTask(opened.db, { projectId, kind: 'estadio', title: 'X', plannedFor: TODAY }),
      'STAGE_RULE'
    )
    expectDomainError(
      () => createTask(opened.db, { projectId, kind: 'estadio', title: 'X', estimatedMinutes: 30 }),
      'STAGE_RULE'
    )
  })

  it('accepts subtasks only inside an estadio of the same project', () => {
    const step = paso('Pedir logo')
    const other = createProject(opened.db, { type: 'propio', name: 'Otro' }).id
    const otherStage = stage('Ajeno', other)

    expectDomainError(() => subtask(step, 'Dentro de un paso'), 'STAGE_RULE')
    expectDomainError(() => subtask(otherStage, 'De otro proyecto'), 'STAGE_RULE')
    expectDomainError(() => subtask(9999, 'Sin estadio'), 'NOT_FOUND')
  })

  it('is backed by the database: an estadio cannot be planned even bypassing the service', () => {
    const hero = stage('Diseñar Hero')
    expect(() =>
      opened.sqlite.prepare(`UPDATE tasks SET planned_for = ? WHERE id = ?`).run(TODAY, hero)
    ).toThrow(/CHECK/)
    const step = paso('Paso')
    expect(() =>
      opened.sqlite.prepare(`UPDATE tasks SET parent_id = ? WHERE id = ?`).run(step, hero)
    ).toThrow(/CHECK/)
  })
})

describe('next action with estadios (R3)', () => {
  it('enters the first estadio and picks its first pending subtask', () => {
    const hero = stage('Diseñar Hero')
    const widths = subtask(hero, 'Revisar ancho de secciones')
    subtask(hero, 'Probar en mobile')
    paso('Pedir logo')

    expect(getProjectDetail(opened.db, projectId).nextActionId).toBe(widths)
    const [summary] = listProjects(opened.db, 'activo')
    expect(summary?.nextAction).toEqual({ id: widths, title: 'Revisar ancho de secciones' })
  })

  it('skips an estadio without pending subtasks', () => {
    stage('Vacío')
    const logo = paso('Pedir logo')

    expect(getProjectDetail(opened.db, projectId).nextActionId).toBe(logo)
  })

  it('warns (R4) when the only thing left is an empty estadio', () => {
    stage('Vacío')

    const [summary] = listProjects(opened.db, 'activo')
    expect(summary?.nextAction).toBeNull()
    expect(summary?.missingNextAction).toBe(true)
  })

  it('counts pasos and subtasks, never estadios', () => {
    const hero = stage('Diseñar Hero')
    const widths = subtask(hero, 'Revisar ancho')
    subtask(hero, 'Probar en mobile')
    paso('Pedir logo')
    completeTask(opened.db, widths, NOW)

    const [summary] = listProjects(opened.db, 'activo')
    expect([summary?.doneTaskCount, summary?.totalTaskCount]).toEqual([1, 3])
  })
})

describe('an estadio finishes with its subtasks (R10)', () => {
  it('is done when the last subtask is completed, and pending again when one reopens', () => {
    const hero = stage('Diseñar Hero')
    const widths = subtask(hero, 'Revisar ancho')
    const mobile = subtask(hero, 'Probar en mobile')

    completeTask(opened.db, widths, NOW)
    expect(doneAtOf(hero)).toBeNull()

    completeTask(opened.db, mobile, LATER)
    expect(doneAtOf(hero)).toEqual(LATER)
    expect(getProjectDetail(opened.db, projectId).doneTasks.map((task) => task.id)).toEqual([hero])

    reopenTask(opened.db, widths)
    expect(doneAtOf(hero)).toBeNull()
  })

  it('reopens when a new subtask is added to a done estadio', () => {
    const hero = stage('Diseñar Hero')
    completeTask(opened.db, subtask(hero, 'Revisar ancho'), NOW)
    expect(doneAtOf(hero)).toEqual(NOW)

    subtask(hero, 'Una más')
    expect(doneAtOf(hero)).toBeNull()
  })

  it('finishes when the only pending subtask left is deleted', () => {
    const hero = stage('Diseñar Hero')
    completeTask(opened.db, subtask(hero, 'Revisar ancho'), NOW)
    // Adding a pending one reopened it; deleting it leaves only done ones.
    const extra = subtask(hero, 'Sobra')

    deleteTask(opened.db, extra, LATER)
    expect(doneAtOf(hero)).toEqual(LATER)
  })

  it('stays pending without subtasks, and cannot be completed or reopened by hand', () => {
    const hero = stage('Diseñar Hero')
    expect(doneAtOf(hero)).toBeNull()
    expectDomainError(() => completeTask(opened.db, hero, NOW), 'STAGE_RULE')
    expectDomainError(() => reopenTask(opened.db, hero), 'STAGE_RULE')
  })

  it('takes its subtasks with it when deleted', () => {
    const hero = stage('Diseñar Hero')
    subtask(hero, 'Revisar ancho')
    subtask(hero, 'Probar en mobile')

    deleteTask(opened.db, hero, NOW)
    expect(opened.db.select().from(tasks).all()).toEqual([])
  })
})

describe('estadios and the day (R2, R7)', () => {
  it('never plans nor prioritizes an estadio', () => {
    const hero = stage('Diseñar Hero')
    expectDomainError(() => planTask(opened.db, hero, TODAY), 'STAGE_RULE')
    expectDomainError(() => setTaskTop(opened.db, hero, TODAY), 'STAGE_RULE')
    expectDomainError(() => updateTask(opened.db, hero, { estimatedMinutes: 30 }), 'STAGE_RULE')
  })

  it('lets subtasks count toward "Las tres" like any task', () => {
    const hero = stage('Diseñar Hero')
    const subtasks = [1, 2, 3, 4].map((n) => subtask(hero, `Sub ${n}`))
    subtasks.slice(0, 3).forEach((id) => setTaskTop(opened.db, id, TODAY))

    expectDomainError(
      () => setTaskTop(opened.db, subtasks[3] as number, TODAY),
      'TOP_LIMIT_REACHED'
    )
  })

  it('shows the estadio of a subtask in Hoy and offers it as a candidate', () => {
    const hero = stage('Diseñar Hero')
    const widths = subtask(hero, 'Revisar ancho')

    const [candidate] = listTodayCandidates(opened.db, TODAY)
    expect(candidate?.id).toBe(widths)
    expect(candidate?.stage).toEqual({ id: hero, title: 'Diseñar Hero' })

    planTask(opened.db, widths, TODAY)
    expect(getToday(opened.db, TODAY).others[0]?.stage).toEqual({ id: hero, title: 'Diseñar Hero' })
  })
})

describe('reordering stays among siblings', () => {
  it('moves a subtask only inside its estadio', () => {
    const hero = stage('Diseñar Hero')
    const a = subtask(hero, 'A')
    const b = subtask(hero, 'B')

    expect(moveTask(opened.db, b, 'up').map((task) => task.id)).toEqual([b, a])
    // At the top of its estadio: it does not jump into the project list.
    expect(moveTask(opened.db, b, 'up').map((task) => task.id)).toEqual([b, a])
  })

  it('reorders the subtasks of one estadio and rejects ids from elsewhere', () => {
    const hero = stage('Diseñar Hero')
    const a = subtask(hero, 'A')
    const b = subtask(hero, 'B')
    const loose = paso('Suelto')

    expect(reorderTasks(opened.db, projectId, hero, [b, a]).map((task) => task.id)).toEqual([b, a])
    expectDomainError(() => reorderTasks(opened.db, projectId, hero, [a, loose]), 'STALE_ORDER')
    expectDomainError(() => reorderTasks(opened.db, projectId, loose, [a, b]), 'STAGE_RULE')
  })
})

describe('setTaskKind', () => {
  it('turns a pending paso into an estadio, out of the day', () => {
    const step = createTask(opened.db, {
      projectId,
      title: 'Diseñar Hero',
      estimatedMinutes: 60,
      plannedFor: TODAY
    }).id
    setTaskTop(opened.db, step, TODAY)

    const converted = setTaskKind(opened.db, step, 'estadio')
    expect(converted).toMatchObject({
      kind: 'estadio',
      plannedFor: null,
      isTop: false,
      estimatedMinutes: null
    })
  })

  it('refuses loose tasks, subtasks and done pasos', () => {
    const hero = stage('Diseñar Hero')
    const sub = subtask(hero, 'Sub')
    const loose = paso('Suelta', null)
    const done = paso('Hecha')
    completeTask(opened.db, done, NOW)

    expectDomainError(() => setTaskKind(opened.db, loose, 'estadio'), 'STAGE_RULE')
    expectDomainError(() => setTaskKind(opened.db, sub, 'estadio'), 'STAGE_RULE')
    expectDomainError(() => setTaskKind(opened.db, done, 'estadio'), 'TASK_ALREADY_DONE')
  })

  it('turns an estadio back into a paso only without subtasks', () => {
    const empty = stage('Vacío')
    const full = stage('Con subtareas')
    subtask(full, 'Sub')

    expect(setTaskKind(opened.db, empty, 'paso').kind).toBe('paso')
    expectDomainError(() => setTaskKind(opened.db, full, 'paso'), 'STAGE_RULE')
  })
})

describe('copying estadios from another project', () => {
  it('copies estadios and subtasks in order, all pending, after the existing tasks', () => {
    const source = projectId
    const hero = stage('Diseñar Hero')
    const widths = createTask(opened.db, {
      projectId: source,
      parentId: hero,
      title: 'Revisar ancho',
      estimatedMinutes: 30
    }).id
    subtask(hero, 'Probar en mobile')
    completeTask(opened.db, widths, NOW)
    stage('Diseñar Footer')
    paso('Pedir logo') // pasos are not copied

    const target = createProject(opened.db, { type: 'trabajo', name: 'Landing 2' }).id
    createTask(opened.db, { projectId: target, title: 'Primero' })

    expect(copyStages(opened.db, { projectId: target, sourceProjectId: source })).toEqual({
      copiedStageCount: 2
    })

    const detail = getProjectDetail(opened.db, target)
    expect(
      detail.pendingTasks.map((task) => ({
        title: task.title,
        kind: task.kind,
        position: task.position,
        subtasks: task.subtasks.map((sub) => [sub.title, sub.estimatedMinutes, sub.doneAt])
      }))
    ).toEqual([
      { title: 'Primero', kind: 'paso', position: 0, subtasks: [] },
      {
        title: 'Diseñar Hero',
        kind: 'estadio',
        position: 1,
        subtasks: [
          ['Revisar ancho', 30, null],
          ['Probar en mobile', null, null]
        ]
      },
      { title: 'Diseñar Footer', kind: 'estadio', position: 2, subtasks: [] }
    ])
    // The source is untouched.
    expect(doneAtOf(widths)).toEqual(NOW)
  })

  it('fails for a project without estadios and for the same project', () => {
    const target = createProject(opened.db, { type: 'trabajo', name: 'Landing 2' }).id
    expectDomainError(
      () => copyStages(opened.db, { projectId: target, sourceProjectId: projectId }),
      'STAGE_RULE'
    )
    expect(copyStagesSchema.safeParse({ projectId, sourceProjectId: projectId }).success).toBe(
      false
    )
  })

  it('lists other projects with estadios, active first', () => {
    const paused = createProject(opened.db, { type: 'trabajo', name: 'A pausado' }).id
    stage('Brief', paused)
    opened.db.update(projects).set({ status: 'pausado' }).run()
    const active = createProject(opened.db, { type: 'trabajo', name: 'Z activo' }).id
    stage('Diseñar Hero', active)
    stage('Diseñar Footer', active)
    createProject(opened.db, { type: 'trabajo', name: 'Sin estadios' })

    expect(listStageSources(opened.db, projectId)).toEqual([
      {
        id: active,
        name: 'Z activo',
        type: 'trabajo',
        status: 'activo',
        stageTitles: ['Diseñar Hero', 'Diseñar Footer']
      },
      { id: paused, name: 'A pausado', type: 'trabajo', status: 'pausado', stageTitles: ['Brief'] }
    ])
  })
})

describe('undo with estadios', () => {
  function everything(): unknown {
    const { db } = opened
    return {
      projects: db.select().from(projects).all(),
      tasks: db.select().from(tasks).all(),
      inbox: db.select().from(inbox).all()
    }
  }

  it('brings back a deleted estadio with its subtasks', () => {
    const hero = stage('Diseñar Hero')
    subtask(hero, 'Revisar ancho')
    subtask(hero, 'Probar en mobile')
    const before = everything()

    const snapshot = takeSnapshot(opened.db, scopeOfTask(opened.db, hero))
    deleteTask(opened.db, hero, NOW)
    restoreSnapshot(opened.db, snapshot)

    expect(everything()).toEqual(before)
  })

  it('removes copied estadios', () => {
    stage('Diseñar Hero')
    const target = createProject(opened.db, { type: 'trabajo', name: 'Landing 2' }).id
    const before = everything()

    const snapshot = takeSnapshot(opened.db, scopeOfProject(target))
    copyStages(opened.db, { projectId: target, sourceProjectId: projectId })
    restoreSnapshot(opened.db, snapshot)

    expect(everything()).toEqual(before)
  })

  it('restores a subtask completion together with its estadio', () => {
    const hero = stage('Diseñar Hero')
    const only = subtask(hero, 'Única')
    const before = everything()

    const snapshot = takeSnapshot(opened.db, scopeOfTask(opened.db, only))
    completeTask(opened.db, only, NOW)
    expect(doneAtOf(hero)).toEqual(NOW)
    restoreSnapshot(opened.db, snapshot)

    expect(everything()).toEqual(before)
  })
})
