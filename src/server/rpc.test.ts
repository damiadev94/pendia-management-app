import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { RpcChannel, RpcInput } from '@shared/rpc'
import { openTestDatabase, type OpenedDatabase } from './db/testing'
import { runRpc } from './rpc'

let opened: OpenedDatabase

beforeEach(async () => {
  opened = await openTestDatabase()
})

afterEach(() => {
  opened.close()
})

/** Loosely typed on purpose: part of these tests send wrong inputs. */
function run(name: RpcChannel, input: unknown): ReturnType<typeof runRpc> {
  return runRpc(opened.db, name, input as RpcInput<RpcChannel>)
}

describe('rpc channels', () => {
  it('rejects invalid input with the Zod message and never reaches the service', async () => {
    const { result } = await run('projects:create', { type: 'estudio', name: 'Inglés' })
    expect(result).toEqual({
      ok: false,
      error: { code: 'INVALID_INPUT', message: 'En estudio, escribí para qué' }
    })
  })

  it('rejects inputs of the wrong shape', async () => {
    expect((await run('projects:get', { projectId: '1' })).result.ok).toBe(false)
    expect((await run('projects:get', null)).result.ok).toBe(false)
    expect((await run('projects:counts', { extra: true })).result.ok).toBe(false)
  })

  it('turns domain errors into data the page can show', async () => {
    expect((await run('projects:get', { projectId: 42 })).result).toEqual({
      ok: false,
      error: {
        code: 'NOT_FOUND',
        message: 'No encontré el proyecto 42. Puede que se haya borrado.'
      }
    })
  })

  it('returns data on success', async () => {
    const created = await run('projects:create', { type: 'trabajo', name: '  Landing ' })
    expect(created.result).toMatchObject({ ok: true, data: { name: 'Landing', status: 'activo' } })
    expect((await run('projects:counts', {})).result).toEqual({
      ok: true,
      data: { activo: 1, pausado: 0, terminado: 0 }
    })
  })

  it('writes at the same time: R2 still allows only three', async () => {
    const ids: number[] = []
    for (const title of ['A', 'B', 'C', 'D', 'E']) {
      const { result } = await run('tasks:create', { projectId: null, title })
      if (!result.ok) throw new Error(result.error.message)
      ids.push((result.data as { id: number }).id)
    }
    const answers = await Promise.all(
      ids.map((taskId) => run('tasks:setTop', { taskId, day: '2026-12-25' }))
    )
    const marked = await opened.client.execute('SELECT count(*) FROM tasks WHERE is_top = 1')
    expect(Number(marked.rows[0]?.[0])).toBeLessThanOrEqual(3)
    expect(answers.filter(({ result }) => result.ok)).toHaveLength(Number(marked.rows[0]?.[0]))
  })
})

describe('undo through the runner', () => {
  async function setup(): Promise<number> {
    const project = await run('projects:create', { type: 'trabajo', name: 'Landing' })
    if (!project.result.ok) throw new Error('setup failed')
    const projectId = (project.result.data as { id: number }).id
    const task = await run('tasks:create', { projectId, title: 'Wireframe' })
    if (!task.result.ok) throw new Error('setup failed')
    return (task.result.data as { id: number }).id
  }

  it('offers undo for an undoable action and restores it', async () => {
    const taskId = await setup()
    const deleted = await run('tasks:delete', { taskId })
    expect(deleted.undoMessage).toBe('Tarea borrada')
    expect((await run('undo:last', {})).result).toEqual({
      ok: true,
      data: { message: 'Deshecho: tarea borrada' }
    })
    expect((await run('tasks:complete', { taskId })).result.ok).toBe(true)
  })

  it('only the last action, once; any other write discards it, reads do not', async () => {
    const taskId = await setup()
    await run('tasks:complete', { taskId })
    await run('projects:list', { status: 'activo' })
    expect((await run('undo:last', {})).result.ok).toBe(true)
    expect((await run('undo:last', {})).result).toMatchObject({
      ok: false,
      error: { code: 'NOTHING_TO_UNDO' }
    })

    await run('tasks:complete', { taskId })
    await run('inbox:capture', { text: 'Otra cosa' })
    expect((await run('undo:last', {})).result).toMatchObject({
      ok: false,
      error: { code: 'NOTHING_TO_UNDO' }
    })
  })

  it('a failed action keeps the previous undo', async () => {
    const taskId = await setup()
    await run('tasks:complete', { taskId })
    expect((await run('tasks:delete', { taskId: 999 })).result.ok).toBe(false)
    expect((await run('undo:last', {})).result).toEqual({
      ok: true,
      data: { message: 'Deshecho: tarea completada' }
    })
  })

  it('changing the style is saved and keeps the last action undoable', async () => {
    const taskId = await setup()
    await run('tasks:complete', { taskId })
    expect((await run('theme:set', { theme: 'suave' })).result.ok).toBe(true)
    expect((await run('theme:get', {})).result).toEqual({ ok: true, data: { theme: 'suave' } })
    expect((await run('undo:last', {})).result.ok).toBe(true)
    expect((await run('theme:set', { theme: 'otro' })).result.ok).toBe(false)
  })
})
