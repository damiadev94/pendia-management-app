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
