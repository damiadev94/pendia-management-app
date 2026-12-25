import { addDays, parseLocalDay } from './dates'

// Reads a quick note and suggests what it means. Only suggests: the person confirms
// everything when sorting the inbox, and the original text is always kept (R6).

export interface CaptureSuggestion {
  /** The text without the recognised tokens. Falls back to the original if nothing is left. */
  title: string
  /** What followed "@", to match against project names. */
  projectQuery: string | null
  plannedFor: string | null
  estimatedMinutes: number | null
  /** Looks like a money movement: it waits in the inbox until stage 2. */
  isMoney: boolean
}

const WEEKDAYS: Record<string, number> = {
  domingo: 0,
  lunes: 1,
  martes: 2,
  miercoles: 3,
  jueves: 4,
  viernes: 5,
  sabado: 6
}

const MONEY_WORDS = new Set(['pague', 'gaste', 'cobre'])
const MAX_MINUTES = 1440

// Letters (any script, with accents), digits, "-" and "_".
const PROJECT_TOKEN = /(^|\s)@([\p{L}\p{N}_-]+)/u
const DURATION_TOKEN =
  /(^|\s)(\d+(?:[.,]\d+)?)\s?(h|hs|hora|horas)(?:\s?(\d{1,2})\s?(?:m|min)?)?(?=\s|$)|(^|\s)(\d+)\s?(m|min|mins|minutos)(?=\s|$)/iu
const WORD = /[\p{L}]+/gu

/** Lowercase without accents: "Miércoles" → "miercoles", "pagué" → "pague". */
export function normalizeForMatch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
}

export function parseCapture(text: string, today: string): CaptureSuggestion {
  // Validates `today` early: a malformed day is a programming error.
  parseLocalDay(today)
  let rest = ` ${text.trim()} `

  let projectQuery: string | null = null
  const project = PROJECT_TOKEN.exec(rest)
  if (project) {
    projectQuery = project[2] ?? null
    rest = rest.replace(project[0], project[1] ?? ' ')
  }

  let estimatedMinutes: number | null = null
  const duration = DURATION_TOKEN.exec(rest)
  if (duration) {
    const minutes = duration[2]
      ? Math.round(Number(duration[2].replace(',', '.')) * 60) + Number(duration[4] ?? 0)
      : Number(duration[6])
    if (minutes > 0 && minutes <= MAX_MINUTES) {
      estimatedMinutes = minutes
      rest = rest.replace(duration[0], ' ')
    }
  }

  let plannedFor: string | null = null
  let isMoney = rest.includes('$')
  for (const match of rest.matchAll(WORD)) {
    const word = normalizeForMatch(match[0])
    if (MONEY_WORDS.has(word)) isMoney = true
    if (plannedFor !== null) continue
    const day = dayFromWord(word, today)
    if (day !== null) {
      plannedFor = day
      rest = removeWordAt(rest, match.index ?? 0, match[0].length)
    }
  }

  const title = rest.replace(/\s+/g, ' ').trim()
  return {
    title: title.length > 0 ? title : text.trim(),
    projectQuery,
    plannedFor,
    estimatedMinutes,
    isMoney
  }
}

/** "hoy", "mañana", or a weekday: the next one, never today ("el próximo"). */
function dayFromWord(word: string, today: string): string | null {
  if (word === 'hoy') return today
  if (word === 'manana') return addDays(today, 1)
  const weekday = WEEKDAYS[word]
  if (weekday === undefined) return null
  const todayWeekday = parseLocalDay(today).getDay()
  const ahead = (weekday - todayWeekday + 7) % 7 || 7
  return addDays(today, ahead)
}

function removeWordAt(text: string, index: number, length: number): string {
  return `${text.slice(0, index)} ${text.slice(index + length)}`
}

export interface ProjectOption {
  id: number
  name: string
}

/**
 * Project whose name contains the query, ignoring case, accents, spaces and dashes.
 * Prefers names that start with it, then the shortest. Null when nothing matches.
 */
export function resolveProject<P extends ProjectOption>(
  query: string | null,
  projects: P[]
): P | null {
  if (!query) return null
  const compact = (value: string): string => normalizeForMatch(value).replace(/[^\p{L}\p{N}]/gu, '')
  const needle = compact(query)
  if (needle.length === 0) return null
  const matches = projects.filter((project) => compact(project.name).includes(needle))
  matches.sort(
    (a, b) =>
      Number(compact(b.name).startsWith(needle)) - Number(compact(a.name).startsWith(needle)) ||
      a.name.length - b.name.length
  )
  return matches[0] ?? null
}
