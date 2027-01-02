import { z } from 'zod'
import type { AppErrorPayload } from '@shared/errors'
import type { RpcChannel, RpcInput, RpcOutput, RpcResponse } from '@shared/rpc'
import {
  captureSchema,
  copyStagesSchema,
  inboxToTaskSchema,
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
import { exportData, saveDailyBackup } from './services/backup'
import {
  discardUndo,
  saveUndo,
  scopeOfProject,
  scopeOfTask,
  takeSnapshot,
  undoLast,
  type UndoScope
} from './services/undo'
import { formatShortDay } from '@shared/dates'
import { plural } from '@shared/format'

// Every channel: validate the input with Zod, call one service, wrap the result.
// Errors travel as data ({ ok: false }), with a message the person can act on.

type Channel<C extends RpcChannel> = {
  schema: z.ZodType<RpcInput<C>>
  handle: (db: AppDatabase, input: RpcInput<C>) => Promise<RpcOutput<C>>
}
type Channels = { [C in RpcChannel]: Channel<C> }

const noInput = z.object({}).strict() as z.ZodType<Record<string, never>>
const projectRef = z.object({ projectId: idSchema })
const taskRef = z.object({ taskId: idSchema })
const dayInput = z.object({ day: daySchema })

// Channels that only read: no transaction, and the last action can still be undone.
const READ_ONLY = new Set<RpcChannel>([
  'projects:list',
  'projects:counts',
  'projects:get',
  'projects:deletionSummary',
  'projects:stageSources',
  'today:get',
  'today:candidates',
  'inbox:list',
  'theme:get',
  'backup:export',
  'search'
])

// Writes that touch no projects, tasks or notes: the last action can still be undone.
const KEEPS_UNDO = new Set<RpcChannel>(['theme:set', 'backup:daily', 'undo:last'])

const CHANNELS: Channels = {
  'projects:list': {
    schema: z.object({ status: projectStatusSchema }),
    handle: (db, { status }) => projects.listProjects(db, status)
  },
  'projects:counts': { schema: noInput, handle: (db) => projects.countProjects(db) },
  'projects:get': {
    schema: projectRef,
    handle: (db, { projectId }) => projects.getProjectDetail(db, projectId)
  },
  'projects:create': {
    schema: createProjectSchema,
    handle: (db, input) => projects.createProject(db, input)
  },
  'projects:update': {
    schema: projectRef.extend({ changes: updateProjectSchema }),
    handle: (db, { projectId, changes }) => projects.updateProject(db, projectId, changes)
  },
  'projects:setStatus': {
    schema: projectRef.extend({ status: projectStatusSchema }),
    handle: (db, { projectId, status }) => projects.setProjectStatus(db, projectId, status)
  },
  'projects:setOngoing': {
    schema: projectRef.extend({ ongoing: z.boolean() }),
    handle: (db, { projectId, ongoing }) => projects.setProjectOngoing(db, projectId, ongoing)
  },
  'projects:deletionSummary': {
    schema: projectRef,
    handle: (db, { projectId }) => projects.getProjectDeletionSummary(db, projectId)
  },
  'projects:delete': {
    schema: projectRef,
    handle: (db, { projectId }) => projects.deleteProject(db, projectId)
  },
  'projects:stageSources': {
    schema: projectRef,
    handle: (db, { projectId }) => stages.listStageSources(db, projectId)
  },
  'projects:copyStages': {
    schema: copyStagesSchema,
    handle: (db, input) => stages.copyStages(db, input)
  },
  'tasks:create': { schema: createTaskSchema, handle: (db, input) => tasks.createTask(db, input) },
  'tasks:update': {
    schema: taskRef.extend({ changes: updateTaskSchema }),
    handle: (db, { taskId, changes }) => tasks.updateTask(db, taskId, changes)
  },
  'tasks:complete': {
    schema: taskRef,
    handle: (db, { taskId }) => tasks.completeTask(db, taskId, new Date())
  },
  'tasks:reopen': { schema: taskRef, handle: (db, { taskId }) => tasks.reopenTask(db, taskId) },
  'tasks:delete': {
    schema: taskRef,
    handle: async (db, { taskId }) => {
      await tasks.deleteTask(db, taskId, new Date())
      return null
    }
  },
  'tasks:setKind': {
    schema: taskRef.extend({ kind: taskKindSchema }),
    handle: (db, { taskId, kind }) => tasks.setTaskKind(db, taskId, kind)
  },
  'tasks:move': {
    schema: taskRef.extend({ direction: moveDirectionSchema }),
    handle: (db, { taskId, direction }) => tasks.moveTask(db, taskId, direction)
  },
  'tasks:reorder': {
    schema: z.object({
      projectId: idSchema.nullable(),
      parentId: idSchema.nullable(),
      orderedTaskIds: z.array(idSchema).max(10000)
    }),
    handle: (db, { projectId, parentId, orderedTaskIds }) =>
      tasks.reorderTasks(db, projectId, parentId, orderedTaskIds)
  },
  'tasks:plan': {
    schema: taskRef.extend({ day: daySchema.nullable() }),
    handle: (db, { taskId, day }) => tasks.planTask(db, taskId, day)
  },
  'tasks:setTop': {
    schema: taskRef.extend({ day: daySchema }),
    handle: (db, { taskId, day }) => tasks.setTaskTop(db, taskId, day)
  },
  'tasks:clearTop': { schema: taskRef, handle: (db, { taskId }) => tasks.clearTaskTop(db, taskId) },
  'today:get': { schema: dayInput, handle: (db, { day }) => today.getToday(db, day) },
  'today:candidates': {
    schema: dayInput,
    handle: (db, { day }) => today.listTodayCandidates(db, day)
  },
  'inbox:capture': {
    schema: captureSchema,
    handle: (db, { text }) => inbox.captureNote(db, text, new Date())
  },
  'inbox:list': { schema: noInput, handle: (db) => inbox.listPendingNotes(db) },
  'inbox:toTask': {
    schema: inboxToTaskSchema,
    handle: (db, input) => inbox.convertNoteToTask(db, input, new Date())
  },
  'inbox:delete': {
    schema: z.object({ inboxId: idSchema }),
    handle: async (db, { inboxId }) => {
      await inbox.deleteNote(db, inboxId)
      return null
    }
  },
  'theme:get': { schema: noInput, handle: async (db) => ({ theme: await getTheme(db) }) },
  'theme:set': {
    schema: z.object({ theme: themeSchema }),
    handle: async (db, { theme }) => {
      await saveTheme(db, theme)
      return { theme }
    }
  },
  'backup:daily': {
    schema: dayInput,
    handle: async (db, { day }) => {
      await saveDailyBackup(db, day)
      return null
    }
  },
  'backup:export': { schema: noInput, handle: (db) => exportData(db) },
  search: {
    schema: z.object({ query: z.string().max(200) }),
    handle: (db, { query }) => search(db, query)
  },
  'undo:last': { schema: noInput, handle: (db) => undoLast(db) }
}

// Which actions can be undone (DESIGN.md §3.3), what they can touch, and what the notice says.
type Undoable<C extends RpcChannel> = {
  scope: (db: AppDatabase, input: RpcInput<C>) => UndoScope | Promise<UndoScope>
  message: (input: RpcInput<C>, output: RpcOutput<C>) => string
}
type UndoableChannels = { [C in RpcChannel]?: Undoable<C> }

const byTask = (db: AppDatabase, { taskId }: { taskId: number }): Promise<UndoScope> =>
  scopeOfTask(db, taskId)
const byProject = (_db: AppDatabase, { projectId }: { projectId: number }): UndoScope =>
  scopeOfProject(projectId)

const STATUS_MESSAGE = {
  activo: 'Proyecto activo de nuevo',
  pausado: 'Proyecto pausado',
  terminado: 'Proyecto terminado'
} as const

const UNDOABLE: UndoableChannels = {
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
  'tasks:clearTop': { scope: byTask, message: () => 'Prioridad quitada' },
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

/**
 * Runs one channel. A write goes in a single transaction with its undo entry: an undoable
 * action replaces the entry, any other write discards it, and a failed one changes nothing.
 */
export async function runRpc<C extends RpcChannel>(
  db: AppDatabase,
  name: C,
  rawInput: unknown
): Promise<RpcResponse<C>> {
  const channel = CHANNELS[name] as Channel<C>
  const parsed = channel.schema.safeParse(rawInput)
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? 'Datos inválidos'
    return { result: { ok: false, error: { code: 'INVALID_INPUT', message } }, undoMessage: null }
  }
  const input = parsed.data
  try {
    if (READ_ONLY.has(name) || KEEPS_UNDO.has(name)) {
      return { result: { ok: true, data: await channel.handle(db, input) }, undoMessage: null }
    }
    return await db.transaction(async (tx) => {
      const undoable = UNDOABLE[name] as Undoable<C> | undefined
      if (!undoable) {
        const data = await channel.handle(tx, input)
        await discardUndo(tx)
        return { result: { ok: true, data }, undoMessage: null }
      }
      const snapshot = await takeSnapshot(tx, await undoable.scope(tx, input))
      const data = await channel.handle(tx, input)
      const undoMessage = undoable.message(input, data)
      await saveUndo(tx, undoMessage, snapshot)
      return { result: { ok: true, data }, undoMessage }
    })
  } catch (error) {
    return { result: { ok: false, error: toErrorPayload(error, name) }, undoMessage: null }
  }
}

function toErrorPayload(error: unknown, channel: RpcChannel): AppErrorPayload {
  if (error instanceof DomainError) {
    return { code: error.code, message: error.message }
  }
  // Unexpected: the details go to the log (they may name tables or hosts), not to the page.
  console.error(`RPC ${channel} failed`, error)
  return {
    code: 'UNEXPECTED',
    message: 'Algo salió mal y no se guardó el cambio. Volvé a intentar en un momento.'
  }
}
