import type { ProjectStatus } from './domain'
import type { IpcResult } from './errors'
import type {
  CreateProjectInput,
  CreateTaskInput,
  MoveDirection,
  UpdateProjectInput,
  UpdateTaskInput
} from './schemas'
import type {
  ProjectCounts,
  ProjectDetail,
  ProjectRecord,
  ProjectSummary,
  TaskRecord,
  TodayTask,
  TodayView
} from './types'

// Single source of truth for renderer ↔ main. The preload builds one function per
// channel from IPC_CHANNEL_LIST; ipc.ts must provide a Zod schema and a handler for each.

export interface StartupNotice {
  kind: 'error' | 'warning'
  message: string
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
  'projects:deletionSummary': { input: ProjectRef; output: { taskCount: number } }
  'projects:delete': { input: ProjectRef; output: { deletedTaskCount: number } }
  'tasks:create': { input: CreateTaskInput; output: TaskRecord }
  'tasks:update': { input: TaskRef & { changes: UpdateTaskInput }; output: TaskRecord }
  'tasks:complete': { input: TaskRef; output: TaskRecord }
  'tasks:reopen': { input: TaskRef; output: TaskRecord }
  'tasks:delete': { input: TaskRef; output: null }
  'tasks:move': { input: TaskRef & { direction: MoveDirection }; output: TaskRecord[] }
  'tasks:reorder': {
    input: { projectId: number | null; orderedTaskIds: number[] }
    output: TaskRecord[]
  }
  'tasks:plan': { input: TaskRef & { day: string | null }; output: TaskRecord }
  'tasks:setTop': { input: TaskRef & { day: string }; output: TaskRecord }
  'tasks:clearTop': { input: TaskRef; output: TaskRecord }
  'today:get': { input: { day: string }; output: TodayView }
  'today:candidates': { input: { day: string }; output: TodayTask[] }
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
  'projects:deletionSummary',
  'projects:delete',
  'tasks:create',
  'tasks:update',
  'tasks:complete',
  'tasks:reopen',
  'tasks:delete',
  'tasks:move',
  'tasks:reorder',
  'tasks:plan',
  'tasks:setTop',
  'tasks:clearTop',
  'today:get',
  'today:candidates'
] as const satisfies readonly IpcChannel[]

// Compile-time check: the list and the contract name exactly the same channels.
type MissingFromList = Exclude<IpcChannel, (typeof IPC_CHANNEL_LIST)[number]>
const everyChannelListed: MissingFromList extends never ? true : MissingFromList = true
void everyChannelListed

/** What window.api exposes: one concrete function per channel. */
export type AppApi = {
  [C in IpcChannel]: (input: IpcInput<C>) => Promise<IpcResult<IpcOutput<C>>>
}
