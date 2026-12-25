import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { OpenedDatabase } from './db/client'
import { openTestDatabase } from './db/testing'
import { buildChannels, runChannel } from './ipc'

let opened: OpenedDatabase
let channels: ReturnType<typeof buildChannels>

beforeEach(async () => {
  opened = await openTestDatabase()
  channels = buildChannels({
    db: opened.db,
    getAppInfo: () => ({ version: '0', databasePath: '', lastBackupDay: null, notices: [] }),
    capture: {
      getShortcut: () => ({ accelerator: 'Control+Alt+Space', registered: true }),
      setShortcut: (accelerator) => ({ accelerator, registered: true }),
      hide: () => undefined,
      resize: () => undefined
    }
  })
})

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
