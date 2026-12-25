import { BrowserWindow, ipcMain } from 'electron'
import { z } from 'zod'
import type { AppErrorPayload, IpcResult } from '@shared/errors'
import type { ShortcutStatus } from '@shared/types'
import {
  EVENT_CHANNELS,
  type AppInfo,
  type IpcChannel,
  type IpcInput,
  type IpcOutput
} from '@shared/ipc'
import {
  captureSchema,
  inboxToTaskSchema,
  shortcutSchema,
  createProjectSchema,
  createTaskSchema,
  daySchema,
  idSchema,
  moveDirectionSchema,
  projectStatusSchema,
  updateProjectSchema,
  updateTaskSchema
} from '@shared/schemas'
import type { AppDatabase } from './db/client'
import { DomainError } from './services/errors'
import * as inbox from './services/inbox'
import * as projects from './services/projects'
import * as tasks from './services/tasks'
import * as today from './services/today'

// Every channel: validate the input with Zod, call one service, wrap the result.
// Errors travel as data ({ ok: false }) because Electron drops custom error fields.

type Channel<C extends IpcChannel> = {
  schema: z.ZodType<IpcInput<C>>
  handle: (input: IpcInput<C>) => IpcOutput<C>
}
type Channels = { [C in IpcChannel]: Channel<C> }

const noInput = z.object({}).strict() as z.ZodType<Record<string, never>>
const projectRef = z.object({ projectId: idSchema })
const taskRef = z.object({ taskId: idSchema })
const dayInput = z.object({ day: daySchema })

/** The capture window and its global shortcut, owned by capture.ts. */
export interface CaptureControls {
  getShortcut: () => ShortcutStatus
  /** Throws DomainError when the combination is invalid or taken. */
  setShortcut: (accelerator: string) => ShortcutStatus
  hide: () => void
  resize: (height: number) => void
}

export interface IpcDependencies {
  db: AppDatabase
  getAppInfo: () => AppInfo
  capture: CaptureControls
}

// Channels that only read: nothing to tell the other windows.
const READ_ONLY = new Set<IpcChannel>([
  'app:info',
  'projects:list',
  'projects:counts',
  'projects:get',
  'projects:deletionSummary',
  'today:get',
  'today:candidates',
  'inbox:list',
  'shortcut:get',
  'capture:hide',
  'capture:resize'
])

export function buildChannels({ db, getAppInfo, capture }: IpcDependencies): Channels {
  return {
    'app:info': { schema: noInput, handle: () => getAppInfo() },
    'projects:list': {
      schema: z.object({ status: projectStatusSchema }),
      handle: ({ status }) => projects.listProjects(db, status)
    },
    'projects:counts': { schema: noInput, handle: () => projects.countProjects(db) },
    'projects:get': {
      schema: projectRef,
      handle: ({ projectId }) => projects.getProjectDetail(db, projectId)
    },
    'projects:create': {
      schema: createProjectSchema,
      handle: (input) => projects.createProject(db, input)
    },
    'projects:update': {
      schema: projectRef.extend({ changes: updateProjectSchema }),
      handle: ({ projectId, changes }) => projects.updateProject(db, projectId, changes)
    },
    'projects:setStatus': {
      schema: projectRef.extend({ status: projectStatusSchema }),
      handle: ({ projectId, status }) => projects.setProjectStatus(db, projectId, status)
    },
    'projects:deletionSummary': {
      schema: projectRef,
      handle: ({ projectId }) => projects.getProjectDeletionSummary(db, projectId)
    },
    'projects:delete': {
      schema: projectRef,
      handle: ({ projectId }) => projects.deleteProject(db, projectId)
    },
    'tasks:create': { schema: createTaskSchema, handle: (input) => tasks.createTask(db, input) },
    'tasks:update': {
      schema: taskRef.extend({ changes: updateTaskSchema }),
      handle: ({ taskId, changes }) => tasks.updateTask(db, taskId, changes)
    },
    'tasks:complete': {
      schema: taskRef,
      handle: ({ taskId }) => tasks.completeTask(db, taskId, new Date())
    },
    'tasks:reopen': { schema: taskRef, handle: ({ taskId }) => tasks.reopenTask(db, taskId) },
    'tasks:delete': {
      schema: taskRef,
      handle: ({ taskId }) => {
        tasks.deleteTask(db, taskId)
        return null
      }
    },
    'tasks:move': {
      schema: taskRef.extend({ direction: moveDirectionSchema }),
      handle: ({ taskId, direction }) => tasks.moveTask(db, taskId, direction)
    },
    'tasks:reorder': {
      schema: z.object({
        projectId: idSchema.nullable(),
        orderedTaskIds: z.array(idSchema).max(10000)
      }),
      handle: ({ projectId, orderedTaskIds }) => tasks.reorderTasks(db, projectId, orderedTaskIds)
    },
    'tasks:plan': {
      schema: taskRef.extend({ day: daySchema.nullable() }),
      handle: ({ taskId, day }) => tasks.planTask(db, taskId, day)
    },
    'tasks:setTop': {
      schema: taskRef.extend({ day: daySchema }),
      handle: ({ taskId, day }) => tasks.setTaskTop(db, taskId, day)
    },
    'tasks:clearTop': { schema: taskRef, handle: ({ taskId }) => tasks.clearTaskTop(db, taskId) },
    'today:get': { schema: dayInput, handle: ({ day }) => today.getToday(db, day) },
    'today:candidates': {
      schema: dayInput,
      handle: ({ day }) => today.listTodayCandidates(db, day)
    },
    'inbox:capture': {
      schema: captureSchema,
      handle: ({ text }) => inbox.captureNote(db, text, new Date())
    },
    'inbox:list': { schema: noInput, handle: () => inbox.listPendingNotes(db) },
    'inbox:toTask': {
      schema: inboxToTaskSchema,
      handle: (input) => inbox.convertNoteToTask(db, input, new Date())
    },
    'inbox:delete': {
      schema: z.object({ inboxId: idSchema }),
      handle: ({ inboxId }) => {
        inbox.deleteNote(db, inboxId)
        return null
      }
    },
    'shortcut:get': { schema: noInput, handle: () => capture.getShortcut() },
    'shortcut:set': {
      schema: shortcutSchema,
      handle: ({ accelerator }) => capture.setShortcut(accelerator)
    },
    'capture:hide': {
      schema: noInput,
      handle: () => {
        capture.hide()
        return null
      }
    },
    'capture:resize': {
      schema: z.object({ height: z.number().int().min(40).max(2000) }),
      handle: ({ height }) => {
        capture.resize(height)
        return null
      }
    }
  }
}

/** Runs one channel. Exported for tests; registerIpc wires it to ipcMain. */
export function runChannel<C extends IpcChannel>(
  channel: Channel<C>,
  name: C,
  rawInput: unknown
): IpcResult<IpcOutput<C>> {
  const parsed = channel.schema.safeParse(rawInput)
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Datos inválidos'
    return { ok: false, error: { code: 'INVALID_INPUT', message } }
  }
  try {
    return { ok: true, data: channel.handle(parsed.data) }
  } catch (error) {
    return { ok: false, error: toErrorPayload(error, name) }
  }
}

export function registerIpc(dependencies: IpcDependencies): void {
  const channels = buildChannels(dependencies)
  for (const name of Object.keys(channels) as IpcChannel[]) {
    ipcMain.handle(name, (event, rawInput: unknown) => {
      const result = runChannel(channels[name] as Channel<typeof name>, name, rawInput)
      if (result.ok && !READ_ONLY.has(name)) notifyOtherWindows(event.sender)
      return result
    })
  }
}

/** The sender refreshes itself (useWrite); the other windows learn here that data changed. */
function notifyOtherWindows(sender: Electron.WebContents): void {
  for (const window of BrowserWindow.getAllWindows()) {
    if (window.webContents !== sender && !window.isDestroyed()) {
      window.webContents.send(EVENT_CHANNELS.dataChanged)
    }
  }
}

function toErrorPayload(error: unknown, channel: IpcChannel): AppErrorPayload {
  if (error instanceof DomainError) {
    return { code: error.code, message: error.message }
  }
  // Unexpected: keep the details in the log, give the person something to act on.
  console.error(`IPC ${channel} failed`, error)
  const detail = error instanceof Error ? error.message : String(error)
  return {
    code: 'UNEXPECTED',
    message: `Algo salió mal y no se guardó el cambio (${detail}). Volvé a intentar; si sigue, cerrá y abrí la app.`
  }
}
