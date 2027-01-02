import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { tasks } from '../db/schema'
import { openTestDatabase, type OpenedDatabase } from '../db/testing'
import { DomainError } from './errors'
import {
  createProject,
  deleteProject,
  getProjectDeletionSummary,
  getProjectDetail,
  listProjects,
  setProjectOngoing,
  setProjectStatus,
  updateProject
} from './projects'
import { completeTask, createTask, moveTask } from './tasks'

const NOW = new Date(2026, 11, 25, 10, 0)
let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

describe('R5: projects are finished, not deleted', () => {
  it('finishing keeps the project and its tasks', async () => {
    const project = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    await createTask(opened.db, { projectId: project.id, title: 'Wireframe' })

    await setProjectStatus(opened.db, project.id, 'terminado')

    expect(await listProjects(opened.db, 'activo')).toEqual([])
    expect(await listProjects(opened.db, 'terminado')).toMatchObject([
      { name: 'Landing', totalTaskCount: 1 }
    ])
    expect((await getProjectDetail(opened.db, project.id)).pendingTasks).toHaveLength(1)
  })

  it('reports how many tasks a deletion takes, then deletes them all', async () => {
    const project = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const other = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    for (const title of ['A', 'B', 'C'])
      await createTask(opened.db, { projectId: project.id, title })
    const done = await createTask(opened.db, { projectId: project.id, title: 'D' })
    await completeTask(opened.db, done.id, NOW)
    await createTask(opened.db, { projectId: other.id, title: 'Pintar' })

    expect(await getProjectDeletionSummary(opened.db, project.id)).toEqual({ taskCount: 4 })
    expect(await deleteProject(opened.db, project.id)).toEqual({ deletedTaskCount: 4 })

    expect(await opened.db.select({ title: tasks.title }).from(tasks).all()).toEqual([
      { title: 'Pintar' }
    ])
    await expect(async () => await getProjectDetail(opened.db, project.id)).rejects.toThrow(
      DomainError
    )
  })

  it('reports a missing project', async () => {
    await expect(async () => await deleteProject(opened.db, 999)).rejects.toThrow(
      'No encontré el proyecto 999'
    )
    await expect(async () => await setProjectStatus(opened.db, 999, 'pausado')).rejects.toThrow(
      DomainError
    )
  })
})

describe('listProjects', () => {
  it('shows next action, "2 de 7" counts and R4 warning', async () => {
    const withTasks = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const empty = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    const allDone = await createProject(opened.db, { type: 'propio', name: 'Mudanza' })
    const first = await createTask(opened.db, { projectId: withTasks.id, title: 'Wireframe' })
    await createTask(opened.db, { projectId: withTasks.id, title: 'Textos' })
    await completeTask(opened.db, first.id, NOW)
    const only = await createTask(opened.db, { projectId: allDone.id, title: 'Cajas' })
    await completeTask(opened.db, only.id, NOW)

    const byName = new Map((await listProjects(opened.db, 'activo')).map((p) => [p.name, p]))

    expect(byName.get('Landing')).toMatchObject({
      nextAction: { title: 'Textos' },
      doneTaskCount: 1,
      totalTaskCount: 2,
      missingNextAction: false
    })
    expect(byName.get('Casa')).toMatchObject({
      nextAction: null,
      totalTaskCount: 0,
      missingNextAction: true
    })
    expect(byName.get('Mudanza')).toMatchObject({ nextAction: null, missingNextAction: true })
    expect(empty.id).toBeGreaterThan(0)
  })

  it('next action in the list follows position, not creation order (R3)', async () => {
    const project = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    await createTask(opened.db, { projectId: project.id, title: 'Primera creada' })
    const second = await createTask(opened.db, { projectId: project.id, title: 'Segunda creada' })
    await moveTask(opened.db, second.id, 'up')

    expect((await listProjects(opened.db, 'activo'))[0]?.nextAction).toEqual({
      id: second.id,
      title: 'Segunda creada'
    })
  })

  it('does not warn about paused projects (R4 applies to active ones)', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Casa' })
    await setProjectStatus(opened.db, project.id, 'pausado')

    expect(await listProjects(opened.db, 'pausado')).toMatchObject([{ missingNextAction: false }])
  })

  it('orders by due date, projects without date last', async () => {
    const late = await createProject(opened.db, { type: 'trabajo', name: 'Sin fecha' })
    const soon = await createProject(opened.db, { type: 'trabajo', name: 'Pronto' })
    const later = await createProject(opened.db, { type: 'trabajo', name: 'Después' })
    await updateProject(opened.db, soon.id, { dueDate: '2027-01-05' })
    await updateProject(opened.db, later.id, { dueDate: '2027-02-01' })

    expect((await listProjects(opened.db, 'activo')).map((p) => p.name)).toEqual([
      'Pronto',
      'Después',
      'Sin fecha'
    ])
    expect(late.dueDate).toBeNull()
  })
})

describe('R9: ongoing projects have no end', () => {
  it('projects have an end unless told otherwise', async () => {
    expect((await createProject(opened.db, { type: 'trabajo', name: 'Landing' })).ongoing).toBe(
      false
    )
    expect(
      await createProject(opened.db, { type: 'propio', name: 'Instagram', ongoing: true })
    ).toMatchObject({ ongoing: true, dueDate: null })
  })

  it('becoming ongoing clears the due date and keeps tasks and notes', async () => {
    const project = await createProject(opened.db, { type: 'propio', name: 'Instagram' })
    await updateProject(opened.db, project.id, { dueDate: '2027-01-15', notes: 'Lunes y jueves' })
    await createTask(opened.db, { projectId: project.id, title: 'Reel 1' })

    expect(await setProjectOngoing(opened.db, project.id, true)).toMatchObject({
      ongoing: true,
      dueDate: null,
      notes: 'Lunes y jueves'
    })
    expect((await getProjectDetail(opened.db, project.id)).pendingTasks).toHaveLength(1)
  })

  it('rejects a due date while ongoing, and accepts it once it has an end', async () => {
    const project = await createProject(opened.db, {
      type: 'propio',
      name: 'Instagram',
      ongoing: true
    })
    await expect(
      async () => await updateProject(opened.db, project.id, { dueDate: '2027-01-15' })
    ).rejects.toThrow('Un proyecto continuo no lleva fecha de cierre')
    expect((await updateProject(opened.db, project.id, { notes: 'x' })).notes).toBe('x')

    await setProjectOngoing(opened.db, project.id, false)
    expect((await updateProject(opened.db, project.id, { dueDate: '2027-01-15' })).dueDate).toBe(
      '2027-01-15'
    )
  })

  it('still warns when it has no next action (R4)', async () => {
    await createProject(opened.db, { type: 'propio', name: 'Instagram', ongoing: true })
    expect(await listProjects(opened.db, 'activo')).toMatchObject([{ missingNextAction: true }])
  })
})

describe('updateProject', () => {
  it('saves notes, name and dates', async () => {
    const project = await createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    expect(
      await updateProject(opened.db, project.id, {
        name: 'Landing nueva',
        notes: 'Ver referencias',
        dueDate: '2027-01-15'
      })
    ).toMatchObject({ name: 'Landing nueva', notes: 'Ver referencias', dueDate: '2027-01-15' })
  })

  it('does not let a study project lose its purpose', async () => {
    const project = await createProject(opened.db, {
      type: 'estudio',
      name: 'Inglés',
      purpose: 'Viajar'
    })
    await expect(
      async () => await updateProject(opened.db, project.id, { purpose: '' })
    ).rejects.toThrow('En estudio, escribí para qué')
    await expect(
      async () => await updateProject(opened.db, project.id, { purpose: null })
    ).rejects.toThrow(DomainError)
  })

  it('stores an empty purpose as null for other types', async () => {
    const project = await createProject(opened.db, {
      type: 'trabajo',
      name: 'Landing',
      purpose: ''
    })
    expect(project.purpose).toBeNull()
  })
})
