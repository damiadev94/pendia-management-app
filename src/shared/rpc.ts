import type { ProjectStatus, TaskKind, Theme } from './domain'
import type { RpcResult } from './errors'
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
  BackupData,
  SearchResults,
  InboxRecord,
  ProjectCounts,
  ProjectDetail,
  ProjectRecord,
  ProjectSummary,
  StageSource,
  TaskRecord,
  TodayTask,
  TodayView
} from './types'

// Single source of truth for browser ↔ server. Each channel is POST /api/rpc/<channel>;
// rpc.ts must provide a Zod schema and a handler for each.

type ProjectRef = { projectId: number }
type TaskRef = { taskId: number }

export interface RpcContract {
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
  'theme:get': { input: Record<string, never>; output: { theme: Theme } }
  'theme:set': { input: { theme: Theme }; output: { theme: Theme } }
  /** Saves the day's copy if there is none yet (one per day, the last 14 are kept). */
  'backup:daily': { input: { day: string }; output: null }
  /** Everything, to download it. */
  'backup:export': { input: Record<string, never>; output: BackupData }
  search: { input: { query: string }; output: SearchResults }
  /** Undoes the last undoable action, if nothing else changed since. */
  'undo:last': { input: Record<string, never>; output: { message: string } }
}

export type RpcChannel = keyof RpcContract
export type RpcInput<C extends RpcChannel> = RpcContract[C]['input']
export type RpcOutput<C extends RpcChannel> = RpcContract[C]['output']

export const RPC_CHANNEL_LIST = [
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
  'theme:get',
  'theme:set',
  'backup:daily',
  'backup:export',
  'search',
  'undo:last'
] as const satisfies readonly RpcChannel[]

// Compile-time check: the list and the contract name exactly the same channels.
type MissingFromList = Exclude<RpcChannel, (typeof RPC_CHANNEL_LIST)[number]>
const everyChannelListed: MissingFromList extends never ? true : MissingFromList = true
void everyChannelListed

/** What the server answers to POST /api/rpc/<channel>. */
export interface RpcResponse<C extends RpcChannel = RpcChannel> {
  result: RpcResult<RpcOutput<C>>
  /** Set when the action just done can be undone: the text of the notice. */
  undoMessage: string | null
}
