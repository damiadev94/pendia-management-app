import type { ProjectStatus, TaskKind, Theme } from './domain'
import type { IpcResult } from './errors'
import type {
  InboxToTaskInput,
  CopyStagesInput,
  CreateProjectInput,
  CreateTaskInput,
  MoveDirection,
  UpdateProjectInput,
  UpdateTaskInput
} from './schemas'
import type {
  SearchResults,
  InboxRecord,
  ShortcutStatus,
  ProjectCounts,
  ProjectDetail,
  ProjectRecord,
  ProjectSummary,
  StageSource,
  TaskRecord,
  TodayTask,
  TodayView
} from './types'

// Single source of truth for renderer ↔ main. The preload builds one function per
// channel from IPC_CHANNEL_LIST; ipc.ts must provide a Zod schema and a handler for each.

export interface StartupNotice {
  kind: 'error' | 'warning'
  message: string
  /** A button next to the notice that fixes it. */
  action?: 'change-shortcut'
}

export interface AppInfo {
  version: string
  databasePath: string
  /** Day (YYYY-MM-DD) of the newest daily backup, or null if there is none yet. */
  lastBackupDay: string | null
  /** Problems found while opening that the person must see and act on. */
  notices: StartupNotice[]
}

type ProjectRef = { projectId: number }
type TaskRef = { taskId: number }

export interface IpcContract {
  'app:info': { input: Record<string, never>; output: AppInfo }
  'projects:list': { input: { status: ProjectStatus }; output: ProjectSummary[] }
  'projects:counts': { input: Record<string, never>; output: ProjectCounts }
  'projects:get': { input: ProjectRef; output: ProjectDetail }
  'projects:create': { input: CreateProjectInput; output: ProjectRecord }
  'projects:update': {
    input: ProjectRef & { changes: UpdateProjectInput }
    output: ProjectRecord
  }
  'projects:setStatus': { input: ProjectRef & { status: ProjectStatus }; output: ProjectRecord }
  'projects:setOngoing': { input: ProjectRef & { ongoing: boolean }; output: ProjectRecord }
  'projects:deletionSummary': { input: ProjectRef; output: { taskCount: number } }
  'projects:delete': { input: ProjectRef; output: { deletedTaskCount: number } }
  /** Other projects with estadios, to copy them into this one. */
  'projects:stageSources': { input: ProjectRef; output: StageSource[] }
  'projects:copyStages': { input: CopyStagesInput; output: { copiedStageCount: number } }
  'tasks:create': { input: CreateTaskInput; output: TaskRecord }
  'tasks:update': { input: TaskRef & { changes: UpdateTaskInput }; output: TaskRecord }
  'tasks:complete': { input: TaskRef; output: TaskRecord }
  'tasks:reopen': { input: TaskRef; output: TaskRecord }
  'tasks:delete': { input: TaskRef; output: null }
  /** Paso → estadio (top-level, pending) or estadio → paso (without subtasks). */
  'tasks:setKind': { input: TaskRef & { kind: TaskKind }; output: TaskRecord }
  'tasks:move': { input: TaskRef & { direction: MoveDirection }; output: TaskRecord[] }
  'tasks:reorder': {
    /** parentId: the estadio whose subtasks are reordered; null for the top-level list. */
    input: { projectId: number | null; parentId: number | null; orderedTaskIds: number[] }
    output: TaskRecord[]
  }
  'tasks:plan': { input: TaskRef & { day: string | null }; output: TaskRecord }
  'tasks:setTop': { input: TaskRef & { day: string }; output: TaskRecord }
  'tasks:clearTop': { input: TaskRef; output: TaskRecord }
  'today:get': { input: { day: string }; output: TodayView }
  'today:candidates': { input: { day: string }; output: TodayTask[] }
  'inbox:capture': { input: { text: string }; output: InboxRecord }
  'inbox:list': { input: Record<string, never>; output: InboxRecord[] }
  'inbox:toTask': { input: InboxToTaskInput; output: TaskRecord }
  'inbox:delete': { input: { inboxId: number }; output: null }
  'shortcut:get': { input: Record<string, never>; output: ShortcutStatus }
  'shortcut:set': { input: { accelerator: string }; output: ShortcutStatus }
  'theme:get': { input: Record<string, never>; output: { theme: Theme } }
  'theme:set': { input: { theme: Theme }; output: { theme: Theme } }
  'capture:hide': { input: Record<string, never>; output: null }
  'capture:resize': { input: { height: number }; output: null }
  search: { input: { query: string }; output: SearchResults }
  /** Undoes the last undoable action, if nothing else changed since. */
  'undo:last': { input: Record<string, never>; output: { message: string } }
}

export type IpcChannel = keyof IpcContract
export type IpcInput<C extends IpcChannel> = IpcContract[C]['input']
export type IpcOutput<C extends IpcChannel> = IpcContract[C]['output']

export const IPC_CHANNEL_LIST = [
  'app:info',
  'projects:list',
  'projects:counts',
  'projects:get',
  'projects:create',
  'projects:update',
  'projects:setStatus',
  'projects:setOngoing',
  'projects:deletionSummary',
  'projects:delete',
  'projects:stageSources',
  'projects:copyStages',
  'tasks:create',
  'tasks:update',
  'tasks:complete',
  'tasks:reopen',
  'tasks:delete',
  'tasks:setKind',
  'tasks:move',
  'tasks:reorder',
  'tasks:plan',
  'tasks:setTop',
  'tasks:clearTop',
  'today:get',
  'today:candidates',
  'inbox:capture',
  'inbox:list',
  'inbox:toTask',
  'inbox:delete',
  'shortcut:get',
  'shortcut:set',
  'theme:get',
  'theme:set',
  'capture:hide',
  'capture:resize',
  'search',
  'undo:last'
] as const satisfies readonly IpcChannel[]

// Compile-time check: the list and the contract name exactly the same channels.
type MissingFromList = Exclude<IpcChannel, (typeof IPC_CHANNEL_LIST)[number]>
const everyChannelListed: MissingFromList extends never ? true : MissingFromList = true
void everyChannelListed

/** What window.api exposes: one concrete function per channel. */
export type AppApi = {
  [C in IpcChannel]: (input: IpcInput<C>) => Promise<IpcResult<IpcOutput<C>>>
}

/** Messages main sends to the windows. Read-only channels are never broadcast. */
export const EVENT_CHANNELS = {
  /** Another window changed data: refetch. */
  dataChanged: 'data:changed',
  /** The capture window was just shown: focus the field. */
  captureShown: 'capture:shown',
  /** The action just done can be undone; carries the message for the notice. */
  undoOffered: 'undo:offered'
} as const

/** What window.events exposes. Each function returns its own unsubscribe. */
export interface AppEvents {
  onDataChanged: (listener: () => void) => () => void
  onCaptureShown: (listener: () => void) => () => void
  onUndoOffered: (listener: (message: string) => void) => () => void
}

/** What window.startup exposes: known before the first request, to paint without a flash. */
export interface StartupValues {
  theme: Theme
}

/** Main hands the saved style to the preload with this command-line argument. */
export const THEME_ARGUMENT = '--tema='
