import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { copyStagesSchema } from '@shared/schemas'
import { inbox, projects, tasks } from '../db/schema'
import { inOrder, openTestDatabase, type OpenedDatabase } from '../db/testing'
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
  projectId = (await createProject(opened.db, { type: 'trabajo', name: 'Landing' })).id
})

afterEach(() => {
  opened.close()
})

async function paso(title: string, inProject: number | null = projectId): Promise<number> {
  return (await createTask(opened.db, { projectId: inProject, title })).id
}

async function stage(title: string, inProject: number = projectId): Promise<number> {
  return (await createTask(opened.db, { projectId: inProject, kind: 'estadio', title })).id
}

async function subtask(
  parentId: number,
  title: string,
  inProject: number = projectId
): Promise<number> {
  return (await createTask(opened.db, { projectId: inProject, parentId, title })).id
}

async function doneAtOf(taskId: number): Promise<Date | null> {
  const detail = await getProjectDetail(opened.db, projectId)
  const all = [...detail.pendingTasks, ...detail.doneTasks].flatMap((item) => [
    item,
    ...item.subtasks
  ])
  const task = all.find((candidate) => candidate.id === taskId)
  if (!task) throw new Error(`Task ${taskId} not in project`)
  return task.doneAt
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

describe('creating estadios and subtasks (R10)', () => {
  it('orders subtasks among themselves, apart from the top-level list', async () => {
    const first = await paso('Pedir logo')
    const hero = await stage('Diseñar Hero')
    const widths = await subtask(hero, 'Revisar ancho de secciones')
    const mobile = await subtask(hero, 'Probar en mobile')
    const footer = await stage('Diseñar Footer')

    const { pendingTasks } = await getProjectDetail(opened.db, projectId)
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

  it('rejects an estadio outside a project, nested, planned or with a duration', async () => {
    const hero = await stage('Diseñar Hero')
    await expectDomainError(
      async () =>
        await createTask(opened.db, { projectId: null, kind: 'estadio', title: 'Suelto' }),
      'STAGE_RULE'
    )
    await expectDomainError(
      async () =>
        await createTask(opened.db, {
          projectId,
          kind: 'estadio',
          parentId: hero,
          title: 'Dentro'
        }),
      'STAGE_RULE'
    )
    await expectDomainError(
      async () =>
        await createTask(opened.db, { projectId, kind: 'estadio', title: 'X', plannedFor: TODAY }),
      'STAGE_RULE'
    )
    await expectDomainError(
      async () =>
        await createTask(opened.db, {
          projectId,
          kind: 'estadio',
          title: 'X',
          estimatedMinutes: 30
        }),
      'STAGE_RULE'
    )
  })

  it('accepts subtasks only inside an estadio of the same project', async () => {
    const step = await paso('Pedir logo')
    const other = (await createProject(opened.db, { type: 'propio', name: 'Otro' })).id
    const otherStage = await stage('Ajeno', other)

    await expectDomainError(async () => await subtask(step, 'Dentro de un paso'), 'STAGE_RULE')
    await expectDomainError(async () => await subtask(otherStage, 'De otro proyecto'), 'STAGE_RULE')
    await expectDomainError(async () => await subtask(9999, 'Sin estadio'), 'NOT_FOUND')
  })

  it('is backed by the database: an estadio cannot be planned even bypassing the service', async () => {
    const hero = await stage('Diseñar Hero')
    await expect(
      opened.client.execute({
        sql: `UPDATE tasks SET planned_for = ? WHERE id = ?`,
        args: [TODAY, hero]
      })
    ).rejects.toThrow(/CHECK/)
    const step = await paso('Paso')
    await expect(
      opened.client.execute({
        sql: `UPDATE tasks SET parent_id = ? WHERE id = ?`,
        args: [step, hero]
      })
    ).rejects.toThrow(/CHECK/)
  })
})

describe('next action with estadios (R3)', () => {
  it('enters the first estadio and picks its first pending subtask', async () => {
    const hero = await stage('Diseñar Hero')
    const widths = await subtask(hero, 'Revisar ancho de secciones')
    await subtask(hero, 'Probar en mobile')
    await paso('Pedir logo')

    expect((await getProjectDetail(opened.db, projectId)).nextActionId).toBe(widths)
    const [summary] = await listProjects(opened.db, 'activo')
    expect(summary?.nextAction).toEqual({ id: widths, title: 'Revisar ancho de secciones' })
  })

  it('skips an estadio without pending subtasks', async () => {
    await stage('Vacío')
    const logo = await paso('Pedir logo')

    expect((await getProjectDetail(opened.db, projectId)).nextActionId).toBe(logo)
  })

  it('warns (R4) when the only thing left is an empty estadio', async () => {
    await stage('Vacío')

    const [summary] = await listProjects(opened.db, 'activo')
    expect(summary?.nextAction).toBeNull()
    expect(summary?.missingNextAction).toBe(true)
  })

  it('counts pasos and subtasks, never estadios', async () => {
    const hero = await stage('Diseñar Hero')
    const widths = await subtask(hero, 'Revisar ancho')
    await subtask(hero, 'Probar en mobile')
    await paso('Pedir logo')
    await completeTask(opened.db, widths, NOW)

    const [summary] = await listProjects(opened.db, 'activo')
    expect([summary?.doneTaskCount, summary?.totalTaskCount]).toEqual([1, 3])
  })
})

describe('an estadio finishes with its subtasks (R10)', () => {
  it('is done when the last subtask is completed, and pending again when one reopens', async () => {
    const hero = await stage('Diseñar Hero')
    const widths = await subtask(hero, 'Revisar ancho')
    const mobile = await subtask(hero, 'Probar en mobile')

    await completeTask(opened.db, widths, NOW)
    expect(await doneAtOf(hero)).toBeNull()

    await completeTask(opened.db, mobile, LATER)
    expect(await doneAtOf(hero)).toEqual(LATER)
    expect((await getProjectDetail(opened.db, projectId)).doneTasks.map((task) => task.id)).toEqual(
      [hero]
    )

    await reopenTask(opened.db, widths)
    expect(await doneAtOf(hero)).toBeNull()
  })

  it('reopens when a new subtask is added to a done estadio', async () => {
    const hero = await stage('Diseñar Hero')
    await completeTask(opened.db, await subtask(hero, 'Revisar ancho'), NOW)
    expect(await doneAtOf(hero)).toEqual(NOW)

    await subtask(hero, 'Una más')
    expect(await doneAtOf(hero)).toBeNull()
  })

  it('finishes when the only pending subtask left is deleted', async () => {
    const hero = await stage('Diseñar Hero')
    await completeTask(opened.db, await subtask(hero, 'Revisar ancho'), NOW)
    // Adding a pending one reopened it; deleting it leaves only done ones.
    const extra = await subtask(hero, 'Sobra')

    await deleteTask(opened.db, extra, LATER)
    expect(await doneAtOf(hero)).toEqual(LATER)
  })

  it('stays pending without subtasks, and cannot be completed or reopened by hand', async () => {
    const hero = await stage('Diseñar Hero')
    expect(await doneAtOf(hero)).toBeNull()
    await expectDomainError(async () => await completeTask(opened.db, hero, NOW), 'STAGE_RULE')
    await expectDomainError(async () => await reopenTask(opened.db, hero), 'STAGE_RULE')
  })

  it('takes its subtasks with it when deleted', async () => {
    const hero = await stage('Diseñar Hero')
    await subtask(hero, 'Revisar ancho')
    await subtask(hero, 'Probar en mobile')

    await deleteTask(opened.db, hero, NOW)
    expect(await opened.db.select().from(tasks).all()).toEqual([])
  })
})

describe('estadios and the day (R2, R7)', () => {
  it('never plans nor prioritizes an estadio', async () => {
    const hero = await stage('Diseñar Hero')
    await expectDomainError(async () => await planTask(opened.db, hero, TODAY), 'STAGE_RULE')
    await expectDomainError(async () => await setTaskTop(opened.db, hero, TODAY), 'STAGE_RULE')
    await expectDomainError(
      async () => await updateTask(opened.db, hero, { estimatedMinutes: 30 }),
      'STAGE_RULE'
    )
  })

  it('lets subtasks count toward "Las tres" like any task', async () => {
    const hero = await stage('Diseñar Hero')
    const subtasks = await inOrder([1, 2, 3, 4], async (n) => await subtask(hero, `Sub ${n}`))
    await inOrder(subtasks.slice(0, 3), async (id) => await setTaskTop(opened.db, id, TODAY))

    await expectDomainError(
      async () => await setTaskTop(opened.db, subtasks[3] as number, TODAY),
      'TOP_LIMIT_REACHED'
    )
  })

  it('shows the estadio of a subtask in Hoy and offers it as a candidate', async () => {
    const hero = await stage('Diseñar Hero')
    const widths = await subtask(hero, 'Revisar ancho')

    const [candidate] = await listTodayCandidates(opened.db, TODAY)
    expect(candidate?.id).toBe(widths)
    expect(candidate?.stage).toEqual({ id: hero, title: 'Diseñar Hero' })

    await planTask(opened.db, widths, TODAY)
    expect((await getToday(opened.db, TODAY)).others[0]?.stage).toEqual({
      id: hero,
      title: 'Diseñar Hero'
    })
  })
})

describe('reordering stays among siblings', () => {
  it('moves a subtask only inside its estadio', async () => {
    const hero = await stage('Diseñar Hero')
    const a = await subtask(hero, 'A')
    const b = await subtask(hero, 'B')

    expect((await moveTask(opened.db, b, 'up')).map((task) => task.id)).toEqual([b, a])
    // At the top of its estadio: it does not jump into the project list.
    expect((await moveTask(opened.db, b, 'up')).map((task) => task.id)).toEqual([b, a])
  })

  it('reorders the subtasks of one estadio and rejects ids from elsewhere', async () => {
    const hero = await stage('Diseñar Hero')
    const a = await subtask(hero, 'A')
    const b = await subtask(hero, 'B')
    const loose = await paso('Suelto')

    expect((await reorderTasks(opened.db, projectId, hero, [b, a])).map((task) => task.id)).toEqual(
      [b, a]
    )
    await expectDomainError(
      async () => await reorderTasks(opened.db, projectId, hero, [a, loose]),
      'STALE_ORDER'
    )
    await expectDomainError(
      async () => await reorderTasks(opened.db, projectId, loose, [a, b]),
      'STAGE_RULE'
    )
  })
})

describe('setTaskKind', () => {
  it('turns a pending paso into an estadio, out of the day', async () => {
    const step = (
      await createTask(opened.db, {
        projectId,
        title: 'Diseñar Hero',
        estimatedMinutes: 60,
        plannedFor: TODAY
      })
    ).id
    await setTaskTop(opened.db, step, TODAY)

    const converted = await setTaskKind(opened.db, step, 'estadio')
    expect(converted).toMatchObject({
      kind: 'estadio',
      plannedFor: null,
      isTop: false,
      estimatedMinutes: null
    })
  })

  it('refuses loose tasks, subtasks and done pasos', async () => {
    const hero = await stage('Diseñar Hero')
    const sub = await subtask(hero, 'Sub')
    const loose = await paso('Suelta', null)
    const done = await paso('Hecha')
    await completeTask(opened.db, done, NOW)

    await expectDomainError(
      async () => await setTaskKind(opened.db, loose, 'estadio'),
      'STAGE_RULE'
    )
    await expectDomainError(async () => await setTaskKind(opened.db, sub, 'estadio'), 'STAGE_RULE')
    await expectDomainError(
      async () => await setTaskKind(opened.db, done, 'estadio'),
      'TASK_ALREADY_DONE'
    )
  })

  it('turns an estadio back into a paso only without subtasks', async () => {
    const empty = await stage('Vacío')
    const full = await stage('Con subtareas')
    await subtask(full, 'Sub')

    expect((await setTaskKind(opened.db, empty, 'paso')).kind).toBe('paso')
    await expectDomainError(async () => await setTaskKind(opened.db, full, 'paso'), 'STAGE_RULE')
  })
})

describe('copying estadios from another project', () => {
  it('copies estadios and subtasks in order, all pending, after the existing tasks', async () => {
    const source = projectId
    const hero = await stage('Diseñar Hero')
    const widths = (
      await createTask(opened.db, {
        projectId: source,
        parentId: hero,
        title: 'Revisar ancho',
        estimatedMinutes: 30
      })
    ).id
    await subtask(hero, 'Probar en mobile')
    await completeTask(opened.db, widths, NOW)
    await stage('Diseñar Footer')
    await paso('Pedir logo') // pasos are not copied

    const target = (await createProject(opened.db, { type: 'trabajo', name: 'Landing 2' })).id
    await createTask(opened.db, { projectId: target, title: 'Primero' })

    expect(await copyStages(opened.db, { projectId: target, sourceProjectId: source })).toEqual({
      copiedStageCount: 2
    })

    const detail = await getProjectDetail(opened.db, target)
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
    expect(await doneAtOf(widths)).toEqual(NOW)
  })

  it('fails for a project without estadios and for the same project', async () => {
    const target = (await createProject(opened.db, { type: 'trabajo', name: 'Landing 2' })).id
    await expectDomainError(
      async () => await copyStages(opened.db, { projectId: target, sourceProjectId: projectId }),
      'STAGE_RULE'
    )
    expect(copyStagesSchema.safeParse({ projectId, sourceProjectId: projectId }).success).toBe(
      false
    )
  })

  it('lists other projects with estadios, active first', async () => {
    const paused = (await createProject(opened.db, { type: 'trabajo', name: 'A pausado' })).id
    await stage('Brief', paused)
    await opened.db.update(projects).set({ status: 'pausado' }).run()
    const active = (await createProject(opened.db, { type: 'trabajo', name: 'Z activo' })).id
    await stage('Diseñar Hero', active)
    await stage('Diseñar Footer', active)
    await createProject(opened.db, { type: 'trabajo', name: 'Sin estadios' })

    expect(await listStageSources(opened.db, projectId)).toEqual([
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
  async function everything(): Promise<unknown> {
    const { db } = opened
    return {
      projects: await db.select().from(projects).all(),
      tasks: await db.select().from(tasks).all(),
      inbox: await db.select().from(inbox).all()
    }
  }

  it('brings back a deleted estadio with its subtasks', async () => {
    const hero = await stage('Diseñar Hero')
    await subtask(hero, 'Revisar ancho')
    await subtask(hero, 'Probar en mobile')
    const before = await everything()

    const snapshot = await takeSnapshot(opened.db, await scopeOfTask(opened.db, hero))
    await deleteTask(opened.db, hero, NOW)
    await restoreSnapshot(opened.db, snapshot)

    expect(await everything()).toEqual(before)
  })

  it('removes copied estadios', async () => {
    await stage('Diseñar Hero')
    const target = (await createProject(opened.db, { type: 'trabajo', name: 'Landing 2' })).id
    const before = await everything()

    const snapshot = await takeSnapshot(opened.db, scopeOfProject(target))
    await copyStages(opened.db, { projectId: target, sourceProjectId: projectId })
    await restoreSnapshot(opened.db, snapshot)

    expect(await everything()).toEqual(before)
  })

  it('restores a subtask completion together with its estadio', async () => {
    const hero = await stage('Diseñar Hero')
    const only = await subtask(hero, 'Única')
    const before = await everything()

    const snapshot = await takeSnapshot(opened.db, await scopeOfTask(opened.db, only))
    await completeTask(opened.db, only, NOW)
    expect(await doneAtOf(hero)).toEqual(NOW)
    await restoreSnapshot(opened.db, snapshot)

    expect(await everything()).toEqual(before)
  })
})
