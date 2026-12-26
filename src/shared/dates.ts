// Day helpers. A "day" is local text YYYY-MM-DD (rule R1).
// Never derive a day from toISOString(): it is UTC, so in Argentina after 21:00 it returns tomorrow.

const SHORT_WEEKDAYS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const
const SHORT_MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic'
] as const

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** Local calendar day of an instant, as YYYY-MM-DD. */
export function toLocalDay(instant: Date): string {
  const year = instant.getFullYear()
  const month = String(instant.getMonth() + 1).padStart(2, '0')
  const day = String(instant.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/** Parses YYYY-MM-DD into a local Date at midnight. Throws on malformed or impossible days. */
export function parseLocalDay(day: string): Date {
  const match = DAY_PATTERN.exec(day)
  if (!match) {
    throw new Error(`Invalid day "${day}": expected YYYY-MM-DD`)
  }
  const [, year, month, date] = match
  const parsed = new Date(Number(year), Number(month) - 1, Number(date))
  if (toLocalDay(parsed) !== day) {
    throw new Error(`Invalid day "${day}": that date does not exist`)
  }
  return parsed
}

/** Short Spanish label, e.g. "Vie 15 ene" (DESIGN.md §8). */
export function formatShortDay(day: string): string {
  const date = parseLocalDay(day)
  return `${SHORT_WEEKDAYS[date.getDay()]} ${date.getDate()} ${SHORT_MONTHS[date.getMonth()]}`
}

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000

/** Whole days from one day to another (negative if `to` is earlier). DST-safe: uses UTC dates. */
export function daysBetween(from: string, to: string): number {
  const fromDate = parseLocalDay(from)
  const toDate = parseLocalDay(to)
  const fromUtc = Date.UTC(fromDate.getFullYear(), fromDate.getMonth(), fromDate.getDate())
  const toUtc = Date.UTC(toDate.getFullYear(), toDate.getMonth(), toDate.getDate())
  return Math.round((toUtc - fromUtc) / MILLISECONDS_PER_DAY)
}

export interface DueDateLabel {
  text: string
  overdue: boolean
}

/** "Venció hace 3 días", "Venció ayer", "Vence hoy" or "Vie 15 ene" (DESIGN.md: never color alone). */
export function describeDueDate(dueDate: string, today: string): DueDateLabel {
  const daysLeft = daysBetween(today, dueDate)
  if (daysLeft < -1) return { text: `Venció hace ${-daysLeft} días`, overdue: true }
  if (daysLeft === -1) return { text: 'Venció ayer', overdue: true }
  if (daysLeft === 0) return { text: 'Vence hoy', overdue: false }
  return { text: formatShortDay(dueDate), overdue: false }
}

/** The day `days` after `day` (negative goes back). */
export function addDays(day: string, days: number): string {
  const date = parseLocalDay(day)
  date.setDate(date.getDate() + days)
  return toLocalDay(date)
}

const LONG_WEEKDAYS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado'
] as const
const LONG_MONTHS = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre'
] as const

/** Long Spanish label, e.g. "Sábado 26 de diciembre". */
export function formatLongDay(day: string): string {
  const date = parseLocalDay(day)
  return `${LONG_WEEKDAYS[date.getDay()]} ${date.getDate()} de ${LONG_MONTHS[date.getMonth()]}`
}
