import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenedDatabase } from '../db/client'
import { tasks } from '../db/schema'
import { openTestDatabase } from '../db/testing'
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
  opened.sqlite.close()
})

describe('R5: projects are finished, not deleted', () => {
  it('finishing keeps the project and its tasks', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    createTask(opened.db, { projectId: project.id, title: 'Wireframe' })

    setProjectStatus(opened.db, project.id, 'terminado')

    expect(listProjects(opened.db, 'activo')).toEqual([])
    expect(listProjects(opened.db, 'terminado')).toMatchObject([
      { name: 'Landing', totalTaskCount: 1 }
    ])
    expect(getProjectDetail(opened.db, project.id).pendingTasks).toHaveLength(1)
  })

  it('reports how many tasks a deletion takes, then deletes them all', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const other = createProject(opened.db, { type: 'propio', name: 'Casa' })
    for (const title of ['A', 'B', 'C']) createTask(opened.db, { projectId: project.id, title })
    const done = createTask(opened.db, { projectId: project.id, title: 'D' })
    completeTask(opened.db, done.id, NOW)
    createTask(opened.db, { projectId: other.id, title: 'Pintar' })

    expect(getProjectDeletionSummary(opened.db, project.id)).toEqual({ taskCount: 4 })
    expect(deleteProject(opened.db, project.id)).toEqual({ deletedTaskCount: 4 })

    expect(opened.db.select({ title: tasks.title }).from(tasks).all()).toEqual([
      { title: 'Pintar' }
    ])
    expect(() => getProjectDetail(opened.db, project.id)).toThrow(DomainError)
  })

  it('reports a missing project', () => {
    expect(() => deleteProject(opened.db, 999)).toThrow('No encontré el proyecto 999')
    expect(() => setProjectStatus(opened.db, 999, 'pausado')).toThrow(DomainError)
  })
})

describe('listProjects', () => {
  it('shows next action, "2 de 7" counts and R4 warning', () => {
    const withTasks = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    const empty = createProject(opened.db, { type: 'propio', name: 'Casa' })
    const allDone = createProject(opened.db, { type: 'propio', name: 'Mudanza' })
    const first = createTask(opened.db, { projectId: withTasks.id, title: 'Wireframe' })
    createTask(opened.db, { projectId: withTasks.id, title: 'Textos' })
    completeTask(opened.db, first.id, NOW)
    const only = createTask(opened.db, { projectId: allDone.id, title: 'Cajas' })
    completeTask(opened.db, only.id, NOW)

    const byName = new Map(listProjects(opened.db, 'activo').map((p) => [p.name, p]))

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

  it('next action in the list follows position, not creation order (R3)', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    createTask(opened.db, { projectId: project.id, title: 'Primera creada' })
    const second = createTask(opened.db, { projectId: project.id, title: 'Segunda creada' })
    moveTask(opened.db, second.id, 'up')

    expect(listProjects(opened.db, 'activo')[0]?.nextAction).toEqual({
      id: second.id,
      title: 'Segunda creada'
    })
  })

  it('does not warn about paused projects (R4 applies to active ones)', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Casa' })
    setProjectStatus(opened.db, project.id, 'pausado')

    expect(listProjects(opened.db, 'pausado')).toMatchObject([{ missingNextAction: false }])
  })

  it('orders by due date, projects without date last', () => {
    const late = createProject(opened.db, { type: 'trabajo', name: 'Sin fecha' })
    const soon = createProject(opened.db, { type: 'trabajo', name: 'Pronto' })
    const later = createProject(opened.db, { type: 'trabajo', name: 'Después' })
    updateProject(opened.db, soon.id, { dueDate: '2027-01-05' })
    updateProject(opened.db, later.id, { dueDate: '2027-02-01' })

    expect(listProjects(opened.db, 'activo').map((p) => p.name)).toEqual([
      'Pronto',
      'Después',
      'Sin fecha'
    ])
    expect(late.dueDate).toBeNull()
  })
})

describe('R9: ongoing projects have no end', () => {
  it('projects have an end unless told otherwise', () => {
    expect(createProject(opened.db, { type: 'trabajo', name: 'Landing' }).ongoing).toBe(false)
    expect(
      createProject(opened.db, { type: 'propio', name: 'Instagram', ongoing: true })
    ).toMatchObject({ ongoing: true, dueDate: null })
  })

  it('becoming ongoing clears the due date and keeps tasks and notes', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Instagram' })
    updateProject(opened.db, project.id, { dueDate: '2027-01-15', notes: 'Lunes y jueves' })
    createTask(opened.db, { projectId: project.id, title: 'Reel 1' })

    expect(setProjectOngoing(opened.db, project.id, true)).toMatchObject({
      ongoing: true,
      dueDate: null,
      notes: 'Lunes y jueves'
    })
    expect(getProjectDetail(opened.db, project.id).pendingTasks).toHaveLength(1)
  })

  it('rejects a due date while ongoing, and accepts it once it has an end', () => {
    const project = createProject(opened.db, { type: 'propio', name: 'Instagram', ongoing: true })
    expect(() => updateProject(opened.db, project.id, { dueDate: '2027-01-15' })).toThrow(
      'Un proyecto continuo no lleva fecha de cierre'
    )
    expect(updateProject(opened.db, project.id, { notes: 'x' }).notes).toBe('x')

    setProjectOngoing(opened.db, project.id, false)
    expect(updateProject(opened.db, project.id, { dueDate: '2027-01-15' }).dueDate).toBe(
      '2027-01-15'
    )
  })

  it('still warns when it has no next action (R4)', () => {
    createProject(opened.db, { type: 'propio', name: 'Instagram', ongoing: true })
    expect(listProjects(opened.db, 'activo')).toMatchObject([{ missingNextAction: true }])
  })
})

describe('updateProject', () => {
  it('saves notes, name and dates', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing' })
    expect(
      updateProject(opened.db, project.id, {
        name: 'Landing nueva',
        notes: 'Ver referencias',
        dueDate: '2027-01-15'
      })
    ).toMatchObject({ name: 'Landing nueva', notes: 'Ver referencias', dueDate: '2027-01-15' })
  })

  it('does not let a study project lose its purpose', () => {
    const project = createProject(opened.db, { type: 'estudio', name: 'Inglés', purpose: 'Viajar' })
    expect(() => updateProject(opened.db, project.id, { purpose: '' })).toThrow(
      'En estudio, escribí para qué'
    )
    expect(() => updateProject(opened.db, project.id, { purpose: null })).toThrow(DomainError)
  })

  it('stores an empty purpose as null for other types', () => {
    const project = createProject(opened.db, { type: 'trabajo', name: 'Landing', purpose: '' })
    expect(project.purpose).toBeNull()
  })
})
