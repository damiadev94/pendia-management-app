import { describe, expect, it } from 'vitest'
import {
  describeUnderstood,
  matchProjects,
  mentionAtCaret,
  mentionFor,
  understandCapture
} from './capture'

const TODAY = '2026-12-25'
const PROJECTS = [
  { id: 1, name: 'Landing nueva' },
  { id: 2, name: 'Inglés' },
  { id: 3, name: 'Rediseño landing' }
]

describe('capture helpers', () => {
  it('describes what was understood', () => {
    const understood = understandCapture('Wireframe @landing mañana 30m', TODAY, PROJECTS)
    expect(describeUnderstood(understood)).toBe('Landing nueva · Sáb 26 dic · 30 min')
    expect(describeUnderstood(understandCapture('Llamar a Ana', TODAY, PROJECTS))).toBeNull()
    expect(describeUnderstood(understandCapture('algo @mudanza', TODAY, PROJECTS))).toBe(
      'Ningún proyecto con «mudanza»'
    )
    expect(describeUnderstood(understandCapture('Pagué la luz', TODAY, PROJECTS))).toMatch(/plata/)
  })

  it('finds the mention being typed', () => {
    expect(mentionAtCaret('Revisar @lan', 12)).toEqual({ start: 8, query: 'lan' })
    expect(mentionAtCaret('@', 1)).toEqual({ start: 0, query: '' })
    expect(mentionAtCaret('ana@mail', 8)).toBeNull()
    expect(mentionAtCaret('Revisar @landing hoy', 20)).toBeNull()
  })

  it('lists matching projects, those that start with it first', () => {
    expect(matchProjects('land', PROJECTS).map((project) => project.id)).toEqual([1, 3])
    expect(matchProjects('', PROJECTS)).toHaveLength(3)
  })

  it('writes a mention that reads back as the same project', () => {
    expect(mentionFor('Landing nueva')).toBe('@Landing-nueva')
    const understood = understandCapture(`Algo ${mentionFor('Rediseño landing')}`, TODAY, PROJECTS)
    expect(understood.project?.id).toBe(3)
  })
})
