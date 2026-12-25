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
