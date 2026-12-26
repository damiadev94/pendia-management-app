import type { ProjectStatus, ProjectType } from './domain'

// Data shapes that cross IPC. Services in main are typed against these, so the
// compiler checks that the database rows still fit what the renderer expects.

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
  /** Rule R3: first pending task by position. Computed on every read, never stored. */
  nextAction: NextAction | null
  doneTaskCount: number
  totalTaskCount: number
  /** Rule R4: active project without pending tasks. Warns, does not block. */
  missingNextAction: boolean
}

export interface ProjectDetail {
  project: ProjectRecord
  /** Ordered by position; the first one is the next action. */
  pendingTasks: TaskRecord[]
  /** Most recently completed first. */
  doneTasks: TaskRecord[]
  nextActionId: number | null
}

export type ProjectCounts = Record<ProjectStatus, number>

export interface TaskProject {
  id: number
  name: string
  type: ProjectRecord['type']
}

/** A task with the project it belongs to (null for loose tasks). */
export interface TodayTask extends TaskRecord {
  project: TaskProject | null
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
  /** "Las tres de hoy", done ones included (they count for R2). */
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

export interface ShortcutStatus {
  /** Electron accelerator, e.g. "Control+Alt+Space". */
  accelerator: string
  /** False when another program holds it: capture from other programs does not work. */
  registered: boolean
}

export interface SearchResults {
  projects: { id: number; name: string; type: ProjectType; status: ProjectStatus }[]
  tasks: { id: number; title: string; done: boolean; project: TaskProject | null }[]
}
