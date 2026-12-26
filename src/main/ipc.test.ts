import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenedDatabase } from './db/client'
import { openTestDatabase } from './db/testing'
import { buildChannels, createIpcRunner, runChannel, type IpcDependencies } from './ipc'

let opened: OpenedDatabase
let channels: ReturnType<typeof buildChannels>

beforeEach(async () => {
  opened = await openTestDatabase()
  channels = buildChannels(dependencies())
})

function dependencies(): IpcDependencies {
  return {
    db: opened.db,
    getAppInfo: () => ({ version: '0', databasePath: '', lastBackupDay: null, notices: [] }),
    capture: {
      getShortcut: () => ({ accelerator: 'Control+Alt+Space', registered: true }),
      setShortcut: (accelerator) => ({ accelerator, registered: true }),
      hide: () => undefined,
      resize: () => undefined
    },
    onThemeChanged: () => undefined
  }
}

afterEach(() => {
  opened.sqlite.close()
})

describe('ipc channels', () => {
  it('rejects invalid input with the Zod message and never reaches the service', () => {
    const result = runChannel(channels['projects:create'], 'projects:create', {
      type: 'estudio',
      name: 'Inglés'
    })
    expect(result).toEqual({
      ok: false,
      error: { code: 'INVALID_INPUT', message: 'En estudio, escribí para qué' }
    })
  })

  it('rejects inputs of the wrong shape', () => {
    expect(runChannel(channels['projects:get'], 'projects:get', { projectId: '1' }).ok).toBe(false)
    expect(runChannel(channels['projects:get'], 'projects:get', null).ok).toBe(false)
    expect(runChannel(channels['app:info'], 'app:info', { extra: true }).ok).toBe(false)
  })

  it('turns domain errors into data the renderer can show', () => {
    const result = runChannel(channels['projects:get'], 'projects:get', { projectId: 42 })
    expect(result).toEqual({
      ok: false,
      error: {
        code: 'NOT_FOUND',
        message: 'No encontré el proyecto 42. Puede que se haya borrado.'
      }
    })
  })

  it('returns data on success', () => {
    const created = runChannel(channels['projects:create'], 'projects:create', {
      type: 'trabajo',
      name: '  Landing '
    })
    expect(created).toMatchObject({ ok: true, data: { name: 'Landing', status: 'activo' } })
    expect(runChannel(channels['projects:counts'], 'projects:counts', {})).toEqual({
      ok: true,
      data: { activo: 1, pausado: 0, terminado: 0 }
    })
  })
})

describe('undo through the runner', () => {
  function setup(): { run: ReturnType<typeof createIpcRunner>['run']; taskId: number } {
    const { run } = createIpcRunner(dependencies())
    const project = run('projects:create', { type: 'trabajo', name: 'Landing' })
    if (!project.result.ok) throw new Error('setup failed')
    const projectId = (project.result.data as { id: number }).id
    const task = run('tasks:create', { projectId, title: 'Wireframe' })
    if (!task.result.ok) throw new Error('setup failed')
    return { run, taskId: (task.result.data as { id: number }).id }
  }

  it('offers undo for an undoable action and restores it', () => {
    const { run, taskId } = setup()
    const deleted = run('tasks:delete', { taskId })
    expect(deleted.undoMessage).toBe('Tarea borrada')
    expect(run('undo:last', {}).result).toEqual({
      ok: true,
      data: { message: 'Deshecho: tarea borrada' }
    })
    expect(run('tasks:complete', { taskId }).result.ok).toBe(true)
  })

  it('only the last action, once; any other write discards it, reads do not', () => {
    const { run, taskId } = setup()
    run('tasks:complete', { taskId })
    run('projects:list', { status: 'activo' })
    expect(run('undo:last', {}).result.ok).toBe(true)
    expect(run('undo:last', {}).result).toMatchObject({
      ok: false,
      error: { code: 'NOTHING_TO_UNDO' }
    })

    run('tasks:complete', { taskId })
    run('inbox:capture', { text: 'Otra cosa' })
    expect(run('undo:last', {}).result).toMatchObject({
      ok: false,
      error: { code: 'NOTHING_TO_UNDO' }
    })
  })

  it('a failed action keeps the previous undo', () => {
    const { run, taskId } = setup()
    run('tasks:complete', { taskId })
    expect(run('tasks:delete', { taskId: 999 }).result.ok).toBe(false)
    expect(run('undo:last', {}).result).toEqual({
      ok: true,
      data: { message: 'Deshecho: tarea completada' }
    })
  })

  it('changing the style is saved and keeps the last action undoable', () => {
    const { run, taskId } = setup()
    run('tasks:complete', { taskId })
    expect(run('theme:set', { theme: 'suave' }).result.ok).toBe(true)
    expect(run('theme:get', {}).result).toEqual({ ok: true, data: { theme: 'suave' } })
    expect(run('undo:last', {}).result.ok).toBe(true)
    expect(run('theme:set', { theme: 'otro' }).result.ok).toBe(false)
  })
})
