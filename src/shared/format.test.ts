import { describe, expect, it } from 'vitest'
import { formatDuration, plural } from './format'

describe('formatDuration', () => {
  it.each([
    [45, '45 min'],
    [60, '1 h'],
    [135, '2 h 15'],
    [65, '1 h 05']
  ])('%i → %s', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected)
  })
})

describe('plural', () => {
  it('picks the form by count', () => {
    expect(plural(1, 'tarea', 'tareas')).toBe('1 tarea')
    expect(plural(0, 'tarea', 'tareas')).toBe('0 tareas')
  })
})
