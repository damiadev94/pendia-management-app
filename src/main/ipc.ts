import { BrowserWindow, ipcMain } from 'electron'
import { z } from 'zod'
import type { AppErrorPayload, IpcResult } from '@shared/errors'
import type { Theme } from '@shared/domain'
import type { ShortcutStatus } from '@shared/types'
import {
  EVENT_CHANNELS,
  IPC_CHANNEL_LIST,
  type AppInfo,
  type IpcChannel,
  type IpcInput,
  type IpcOutput
} from '@shared/ipc'
import {
  captureSchema,
  copyStagesSchema,
  inboxToTaskSchema,
  shortcutSchema,
  createProjectSchema,
  createTaskSchema,
  daySchema,
  idSchema,
  moveDirectionSchema,
  projectStatusSchema,
  taskKindSchema,
  themeSchema,
  updateProjectSchema,
  updateTaskSchema
} from '@shared/schemas'
import type { AppDatabase } from './db/client'
import { DomainError } from './services/errors'
import * as inbox from './services/inbox'
import * as projects from './services/projects'
import { search } from './services/search'
import { getTheme, saveTheme } from './services/settings'
import * as stages from './services/stages'
import * as tasks from './services/tasks'
import * as today from './services/today'
import {
  nothingToUndo,
  restoreSnapshot,
  scopeOfProject,
  scopeOfTask,
  takeSnapshot,
  type Snapshot,
  type UndoScope
} from './services/undo'
import { formatShortDay } from '@shared/dates'
import { plural } from '@shared/format'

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
  /** Lets the window match the new style (title bar symbols, background). */
  onThemeChanged: (theme: Theme) => void
}

// Channels that only read: nothing to tell the other windows.
const READ_ONLY = new Set<IpcChannel>([
  'app:info',
  'projects:list',
  'projects:counts',
  'projects:get',
  'projects:deletionSummary',
  'projects:stageSources',
  'today:get',
  'today:candidates',
  'inbox:list',
  'shortcut:get',
  'theme:get',
  'capture:hide',
  'capture:resize',
  'search'
])

interface ChannelContext {
  /** Restores the last snapshot; provided by createIpcRunner. */
  undoLast: () => { message: string }
}

export function buildChannels(
  { db, getAppInfo, capture, onThemeChanged }: IpcDependencies,
  { undoLast }: ChannelContext = {
    undoLast: () => {
      throw nothingToUndo()
    }
  }
): Channels {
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
    'projects:setOngoing': {
      schema: projectRef.extend({ ongoing: z.boolean() }),
      handle: ({ projectId, ongoing }) => projects.setProjectOngoing(db, projectId, ongoing)
    },
    'projects:deletionSummary': {
      schema: projectRef,
      handle: ({ projectId }) => projects.getProjectDeletionSummary(db, projectId)
    },
    'projects:delete': {
      schema: projectRef,
      handle: ({ projectId }) => projects.deleteProject(db, projectId)
    },
    'projects:stageSources': {
      schema: projectRef,
      handle: ({ projectId }) => stages.listStageSources(db, projectId)
    },
    'projects:copyStages': {
      schema: copyStagesSchema,
      handle: (input) => stages.copyStages(db, input)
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
        tasks.deleteTask(db, taskId, new Date())
        return null
      }
    },
    'tasks:setKind': {
      schema: taskRef.extend({ kind: taskKindSchema }),
      handle: ({ taskId, kind }) => tasks.setTaskKind(db, taskId, kind)
    },
    'tasks:move': {
      schema: taskRef.extend({ direction: moveDirectionSchema }),
      handle: ({ taskId, direction }) => tasks.moveTask(db, taskId, direction)
    },
    'tasks:reorder': {
      schema: z.object({
        projectId: idSchema.nullable(),
        parentId: idSchema.nullable(),
        orderedTaskIds: z.array(idSchema).max(10000)
      }),
      handle: ({ projectId, parentId, orderedTaskIds }) =>
        tasks.reorderTasks(db, projectId, parentId, orderedTaskIds)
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
    'theme:get': { schema: noInput, handle: () => ({ theme: getTheme(db) }) },
    'theme:set': {
      schema: z.object({ theme: themeSchema }),
      handle: ({ theme }) => {
        saveTheme(db, theme)
        onThemeChanged(theme)
        return { theme }
      }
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
    },
    search: {
      schema: z.object({ query: z.string().max(200) }),
      handle: ({ query }) => search(db, query)
    },
    'undo:last': { schema: noInput, handle: () => undoLast() }
  }
}

// Which actions can be undone (DESIGN.md §3.3), what they can touch, and what the notice says.
type Undoable<C extends IpcChannel> = {
  scope: (db: AppDatabase, input: IpcInput<C>) => UndoScope
  message: (input: IpcInput<C>, output: IpcOutput<C>) => string
}
type UndoableChannels = { [C in IpcChannel]?: Undoable<C> }

const byTask = (db: AppDatabase, { taskId }: { taskId: number }): UndoScope =>
  scopeOfTask(db, taskId)
const byProject = (_db: AppDatabase, { projectId }: { projectId: number }): UndoScope =>
  scopeOfProject(projectId)

const STATUS_MESSAGE = {
  activo: 'Proyecto activo de nuevo',
  pausado: 'Proyecto pausado',
  terminado: 'Proyecto terminado'
} as const

export const UNDOABLE: UndoableChannels = {
  'tasks:complete': { scope: byTask, message: () => 'Tarea completada' },
  'tasks:reopen': { scope: byTask, message: () => 'Tarea reabierta' },
  'tasks:delete': { scope: byTask, message: () => 'Tarea borrada' },
  'tasks:move': { scope: byTask, message: () => 'Tarea movida' },
  'tasks:setKind': {
    scope: byTask,
    message: ({ kind }) => (kind === 'estadio' ? 'Convertida en estadio' : 'Convertido en paso')
  },
  'tasks:reorder': {
    scope: (_db, { projectId }) => ({ projectIds: [], taskGroups: [projectId], inboxIds: [] }),
    message: () => 'Orden cambiado'
  },
  'tasks:plan': {
    scope: byTask,
    message: ({ day }) =>
      day === null ? 'Tarea sacada del día' : `Tarea planificada para el ${formatShortDay(day)}`
  },
  'tasks:setTop': { scope: byTask, message: () => 'Tarea priorizada' },
  'tasks:clearTop': { scope: byTask, message: () => 'Tarea quitada de las tres' },
  'projects:copyStages': {
    scope: byProject,
    message: (_input, { copiedStageCount }) =>
      plural(copiedStageCount, 'estadio copiado', 'estadios copiados')
  },
  'projects:setStatus': { scope: byProject, message: ({ status }) => STATUS_MESSAGE[status] },
  'projects:setOngoing': {
    scope: byProject,
    message: ({ ongoing }) => (ongoing ? 'Proyecto continuo' : 'Proyecto con final')
  },
  'projects:delete': {
    scope: byProject,
    message: (_input, { deletedTaskCount }) =>
      deletedTaskCount === 0
        ? 'Proyecto borrado'
        : `Proyecto borrado con ${plural(deletedTaskCount, 'tarea', 'tareas')}`
  },
  'inbox:toTask': {
    scope: (_db, { inboxId, task }) => ({
      projectIds: [],
      taskGroups: [task.projectId],
      inboxIds: [inboxId]
    }),
    message: () => 'Tarea creada desde la bandeja'
  },
  'inbox:delete': {
    scope: (_db, { inboxId }) => ({ projectIds: [], taskGroups: [], inboxIds: [inboxId] }),
    message: () => 'Anotación borrada'
  }
}

export interface IpcRunResult {
  result: IpcResult<unknown>
  /** True when the call changed data (the other windows must refresh). */
  wrote: boolean
  /** Set when the action can be undone: the notice text. */
  undoMessage: string | null
}

/**
 * Runs channels and keeps the single undo entry: an undoable action replaces it, any
 * other write discards it, so undo never overwrites a later change.
 */
export function createIpcRunner(dependencies: IpcDependencies): {
  run: (name: IpcChannel, rawInput: unknown) => IpcRunResult
} {
  let last: { snapshot: Snapshot; message: string } | null = null
  const channels = buildChannels(dependencies, {
    undoLast: () => {
      if (!last) throw nothingToUndo()
      const { snapshot, message } = last
      last = null
      restoreSnapshot(dependencies.db, snapshot)
      return { message: `Deshecho: ${message.charAt(0).toLowerCase()}${message.slice(1)}` }
    }
  })

  function run<C extends IpcChannel>(name: C, rawInput: unknown): IpcRunResult {
    const channel = channels[name] as Channel<C>
    const undoable = UNDOABLE[name] as Undoable<C> | undefined
    const parsed = channel.schema.safeParse(rawInput)
    // Snapshot only valid input; invalid input is rejected by runChannel below.
    const snapshot =
      undoable && parsed.success
        ? takeSnapshot(dependencies.db, undoable.scope(dependencies.db, parsed.data))
        : null

    const result = runChannel(channel, name, rawInput)
    const wrote = result.ok && !READ_ONLY.has(name)
    let undoMessage: string | null = null
    // Changing the style touches no data: the last action can still be undone.
    if (wrote && name !== 'undo:last' && name !== 'theme:set') {
      if (undoable && snapshot && parsed.success && result.ok) {
        undoMessage = undoable.message(parsed.data, result.data)
        last = { snapshot, message: undoMessage }
      } else {
        last = null
      }
    }
    return { result, wrote, undoMessage }
  }

  return { run }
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
  const runner = createIpcRunner(dependencies)
  for (const name of IPC_CHANNEL_LIST) {
    ipcMain.handle(name, (event, rawInput: unknown) => {
      const { result, wrote, undoMessage } = runner.run(name, rawInput)
      if (wrote) notifyOtherWindows(event.sender)
      if (undoMessage) event.sender.send(EVENT_CHANNELS.undoOffered, undoMessage)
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
