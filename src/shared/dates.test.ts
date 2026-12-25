import { describe, expect, it } from 'vitest'
import {
  addDays,
  daysBetween,
  describeDueDate,
  formatShortDay,
  parseLocalDay,
  toLocalDay
} from './dates'

// vitest.config.ts pins TZ to America/Argentina/Buenos_Aires (UTC-3).
describe('toLocalDay', () => {
  it('keeps the local day after 21:00 in Argentina, where toISOString already says tomorrow', () => {
    const lateNight = new Date(2026, 11, 25, 22, 30) // 25 Dec 22:30 local = 26 Dec 01:30 UTC
    expect(lateNight.toISOString().slice(0, 10)).toBe('2026-12-26')
    expect(toLocalDay(lateNight)).toBe('2026-12-25')
  })

  it('pads month and day', () => {
    expect(toLocalDay(new Date(2027, 0, 5, 9, 0))).toBe('2027-01-05')
  })
})

describe('parseLocalDay', () => {
  it('round-trips with toLocalDay', () => {
    expect(toLocalDay(parseLocalDay('2026-03-01'))).toBe('2026-03-01')
  })

  it.each(['2026-02-30', '2026-13-01', '26-01-01', '2026-1-1', ''])('rejects "%s"', (day) => {
    expect(() => parseLocalDay(day)).toThrow()
  })
})

describe('formatShortDay', () => {
  it('uses the DESIGN.md format', () => {
    expect(formatShortDay('2027-01-15')).toBe('Vie 15 ene')
    expect(formatShortDay('2026-12-25')).toBe('Vie 25 dic')
    expect(formatShortDay('2026-11-04')).toBe('Mié 4 nov')
  })
})

describe('daysBetween', () => {
  it('counts calendar days, also across the end of the year', () => {
    expect(daysBetween('2026-12-25', '2027-01-01')).toBe(7)
    expect(daysBetween('2026-12-25', '2026-12-22')).toBe(-3)
  })
})

describe('describeDueDate', () => {
  it('says how late, in words', () => {
    expect(describeDueDate('2026-12-22', '2026-12-25')).toEqual({
      text: 'Venció hace 3 días',
      overdue: true
    })
    expect(describeDueDate('2026-12-24', '2026-12-25')).toEqual({
      text: 'Venció ayer',
      overdue: true
    })
    expect(describeDueDate('2026-12-25', '2026-12-25')).toEqual({
      text: 'Vence hoy',
      overdue: false
    })
    expect(describeDueDate('2027-01-15', '2026-12-25')).toEqual({
      text: 'Vie 15 ene',
      overdue: false
    })
  })
})

describe('addDays', () => {
  it('crosses months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })
})
