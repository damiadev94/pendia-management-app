import { formatShortDay } from '@shared/dates'
import { formatDuration } from '@shared/format'
import {
  normalizeForMatch,
  parseCapture,
  resolveProject,
  type ProjectOption
} from '@shared/parseCapture'

// What the capture field shows under the text: the suggestion in words.

export interface UnderstoodCapture<P extends ProjectOption> {
  project: P | null
  plannedFor: string | null
  estimatedMinutes: number | null
  isMoney: boolean
  title: string
  /** "@algo" written but no project matches. */
  unknownProject: string | null
}

export function understandCapture<P extends ProjectOption>(
  text: string,
  today: string,
  projects: P[]
): UnderstoodCapture<P> {
  const suggestion = parseCapture(text, today)
  const project = resolveProject(suggestion.projectQuery, projects)
  return {
    project,
    plannedFor: suggestion.plannedFor,
    estimatedMinutes: suggestion.estimatedMinutes,
    isMoney: suggestion.isMoney,
    title: suggestion.title,
    unknownProject:
      suggestion.projectQuery !== null && project === null ? suggestion.projectQuery : null
  }
}

/** "Landing · Sáb 26 dic · 30 min", or null when nothing was recognised. */
export function describeUnderstood(understood: UnderstoodCapture<ProjectOption>): string | null {
  if (understood.isMoney) return 'Movimiento de plata: queda en la bandeja hasta que exista Plata.'
  const parts = [
    understood.project?.name ??
      (understood.unknownProject ? `Ningún proyecto con «${understood.unknownProject}»` : null),
    understood.plannedFor ? formatShortDay(understood.plannedFor) : null,
    understood.estimatedMinutes !== null ? formatDuration(understood.estimatedMinutes) : null
  ].filter((part): part is string => part !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

const MENTION_AT_CARET = /(^|\s)@([\p{L}\p{N}_-]*)$/u

/** The "@algo" being typed right before the caret, if any. */
export function mentionAtCaret(
  text: string,
  caret: number
): { start: number; query: string } | null {
  const match = MENTION_AT_CARET.exec(text.slice(0, caret))
  if (!match) return null
  const query = match[2] ?? ''
  return { start: caret - query.length - 1, query }
}

/** Projects for the "@" list: those that contain the query, best first. */
export function matchProjects<P extends ProjectOption>(
  query: string,
  projects: P[],
  limit = 6
): P[] {
  const compact = (value: string): string => normalizeForMatch(value).replace(/[^\p{L}\p{N}]/gu, '')
  const needle = compact(query)
  return projects
    .filter((project) => compact(project.name).includes(needle))
    .sort(
      (a, b) =>
        Number(compact(b.name).startsWith(needle)) - Number(compact(a.name).startsWith(needle)) ||
        a.name.localeCompare(b.name, 'es')
    )
    .slice(0, limit)
}

/** "Landing nueva" → "@Landing-nueva": one token that parseCapture reads back. */
export function mentionFor(name: string): string {
  return `@${name.trim().replace(/[^\p{L}\p{N}_-]+/gu, '-')}`
}
