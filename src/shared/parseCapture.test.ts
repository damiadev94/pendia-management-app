import { describe, expect, it } from 'vitest'
import { parseCapture, resolveProject } from './parseCapture'

// 2026-12-25 is a Friday.
const TODAY = '2026-12-25'

describe('parseCapture', () => {
  it('keeps plain text as the title and suggests nothing', () => {
    expect(parseCapture('Llamar a Ana', TODAY)).toEqual({
      title: 'Llamar a Ana',
      projectQuery: null,
      plannedFor: null,
      estimatedMinutes: null,
      isMoney: false
    })
  })

  it('reads project, day and duration and removes them from the title', () => {
    expect(parseCapture('Revisar textos @landing mañana 30m', TODAY)).toEqual({
      title: 'Revisar textos',
      projectQuery: 'landing',
      plannedFor: '2026-12-26',
      estimatedMinutes: 30,
      isMoney: false
    })
  })

  it('understands hoy, mañana without accent and capital letters', () => {
    expect(parseCapture('Hoy pagar la luz', TODAY).plannedFor).toBe(TODAY)
    expect(parseCapture('llamar manana', TODAY).plannedFor).toBe('2026-12-26')
    expect(parseCapture('Llamar MAÑANA', TODAY).plannedFor).toBe('2026-12-26')
  })

  it('a weekday is the next one, never today', () => {
    expect(parseCapture('reunión lunes', TODAY).plannedFor).toBe('2026-12-28')
    expect(parseCapture('reunión miércoles', TODAY).plannedFor).toBe('2026-12-30')
    expect(parseCapture('reunión sabado', TODAY).plannedFor).toBe('2026-12-26')
    expect(parseCapture('reunión viernes', TODAY).plannedFor).toBe('2027-01-01')
  })

  it.each([
    ['30m', 30],
    ['45 min', 45],
    ['2h', 120],
    ['1h30', 90],
    ['1h 30m', 90],
    ['1,5h', 90],
    ['2 horas', 120]
  ])('reads the duration "%s"', (token, minutes) => {
    expect(parseCapture(`Escribir ${token}`, TODAY)).toMatchObject({
      title: 'Escribir',
      estimatedMinutes: minutes
    })
  })

  it('ignores numbers that are not durations', () => {
    expect(parseCapture('Comprar 3 sillas', TODAY)).toMatchObject({
      title: 'Comprar 3 sillas',
      estimatedMinutes: null
    })
    expect(parseCapture('Ver capítulo 30', TODAY).estimatedMinutes).toBeNull()
  })

  it('flags money: pagué, gasté, cobré or $', () => {
    expect(parseCapture('Pagué la luz 45000', TODAY).isMoney).toBe(true)
    expect(parseCapture('gaste en el super', TODAY).isMoney).toBe(true)
    expect(parseCapture('Cobré a Juan', TODAY).isMoney).toBe(true)
    expect(parseCapture('Internet $ 15.000', TODAY).isMoney).toBe(true)
    expect(parseCapture('Pagar internet', TODAY).isMoney).toBe(false)
  })

  it('does not take an e-mail as a project', () => {
    expect(parseCapture('Escribir a ana@mail.com', TODAY).projectQuery).toBeNull()
  })

  it('uses only the first day word and keeps the others in the title', () => {
    expect(parseCapture('hoy pensar qué hacer mañana', TODAY)).toMatchObject({
      plannedFor: TODAY,
      title: 'pensar qué hacer mañana'
    })
  })

  it('never returns an empty title: falls back to the original text', () => {
    expect(parseCapture('@landing mañana', TODAY).title).toBe('@landing mañana')
  })
})

describe('resolveProject', () => {
  const projects = [
    { id: 1, name: 'Landing nueva' },
    { id: 2, name: 'Rediseño landing' },
    { id: 3, name: 'Inglés' }
  ]

  it('matches ignoring case, accents and separators, preferring the start of the name', () => {
    expect(resolveProject('landing', projects)?.id).toBe(1)
    expect(resolveProject('landing-nueva', projects)?.id).toBe(1)
    expect(resolveProject('ingles', projects)?.id).toBe(3)
    expect(resolveProject('diseno', projects)?.id).toBe(2)
  })

  it('returns null when nothing matches', () => {
    expect(resolveProject('mudanza', projects)).toBeNull()
    expect(resolveProject(null, projects)).toBeNull()
  })
})
