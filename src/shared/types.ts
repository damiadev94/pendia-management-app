import type { ProjectStatus, ProjectType, TaskKind } from './domain'

// Data shapes that cross the network. Services are typed against these, so the
// compiler checks that the database rows still fit what the browser expects.

export interface ProjectRecord {
  id: number
  type: ProjectType
  status: ProjectStatus
  name: string
  purpose: string | null
  notes: string
  dueDate: string | null
  /** Rule R9: a project without an end, like "Publicaciones de Instagram". Never has a due date. */
  ongoing: boolean
  estimatedMinutes: number | null
  createdAt: Date
}

export interface TaskRecord {
  id: number
  projectId: number | null
  kind: TaskKind
  /** The estadio this subtask belongs to; null for top-level tasks. */
  parentId: number | null
  title: string
  position: number
  estimatedMinutes: number | null
  dueDate: string | null
  plannedFor: string | null
  isTop: boolean
  doneAt: Date | null
  createdAt: Date
}

export interface NextAction {
  id: number
  title: string
}

export interface ProjectSummary extends ProjectRecord {
  /** Rule R3: first pending paso, entering estadios. Computed on every read, never stored. */
  nextAction: NextAction | null
  /** Pasos and subtasks only: an estadio is not something to do. */
  doneTaskCount: number
  totalTaskCount: number
  /** Rule R4: active project without pending tasks. Warns, does not block. */
  missingNextAction: boolean
}

/** A top-level task of a project. Only an estadio has subtasks. */
export interface ProjectItem extends TaskRecord {
  /** Pending ones by position, then done ones, most recently completed first. */
  subtasks: TaskRecord[]
}

export interface ProjectDetail {
  project: ProjectRecord
  /** Top-level pasos and estadios not done, ordered by position. */
  pendingTasks: ProjectItem[]
  /** Most recently completed first. */
  doneTasks: ProjectItem[]
  /** Rule R3: a paso or the first pending subtask of an estadio. */
  nextActionId: number | null
}

/** A project that has estadios to copy from (rule R10, "Copiar estadios de…"). */
export interface StageSource {
  id: number
  name: string
  type: ProjectType
  status: ProjectStatus
  stageTitles: string[]
}

export type ProjectCounts = Record<ProjectStatus, number>

export interface TaskProject {
  id: number
  name: string
  type: ProjectRecord['type']
}

export interface TaskStage {
  id: number
  title: string
}

/** A task with the project it belongs to (null for loose tasks) and its estadio, if any. */
export interface TodayTask extends TaskRecord {
  project: TaskProject | null
  stage: TaskStage | null
}

/** Rule R7: what is planned for the day against the daily capacity. */
export interface DayLoad {
  capacityMinutes: number
  plannedMinutes: number
  /** "Otras" = projects of type propio plus loose tasks. */
  byGroup: { trabajo: number; estudio: number; otras: number }
  /** Planned tasks without an estimate: they are not in the total. */
  unestimatedCount: number
  /** 0 when within capacity. Shown, never blocks. */
  overMinutes: number
}

export interface DueSoonItem {
  kind: 'task' | 'project'
  id: number
  title: string
  dueDate: string
  /** For tasks: the project to open. For projects: the project itself. */
  projectId: number | null
}

export interface TodayView {
  day: string
  load: DayLoad
  /** "Prioridad", done ones included (they count for R2). */
  top: TodayTask[]
  /** "Si queda tiempo": planned for today, not top. */
  others: TodayTask[]
  /** Rule R8: planned for an earlier day and not done. Waiting for a decision. */
  leftover: TodayTask[]
  /** Pending tasks and active projects due within 7 days, or overdue. */
  dueSoon: DueSoonItem[]
  /** Rule R4: active projects without a next action. */
  missingNextAction: TaskProject[]
}

/** A note waiting in the inbox: the text exactly as it was written (R6). */
export interface InboxRecord {
  id: number
  rawText: string
  createdAt: Date
}

/** A note with its sorting data, as stored. */
export interface InboxRow extends InboxRecord {
  processedAt: Date | null
  taskId: number | null
}

/** All the person's data: what a copy holds and what the import reads. Never the login. */
export interface BackupData {
  version: 1
  projects: ProjectRecord[]
  tasks: TaskRecord[]
  inbox: InboxRow[]
  settings: { dailyCapacityMinutes: number; captureShortcut: string; theme: string }
}

export interface SearchResults {
  projects: { id: number; name: string; type: ProjectType; status: ProjectStatus }[]
  tasks: {
    id: number
    title: string
    kind: TaskKind
    done: boolean
    project: TaskProject | null
    stage: TaskStage | null
  }[]
}
