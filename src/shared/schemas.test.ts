import { describe, expect, it } from 'vitest'
import { createProjectSchema, createTaskSchema, daySchema, updateTaskSchema } from './schemas'

describe('createProjectSchema', () => {
  it('needs only name and type, and trims the name', () => {
    expect(createProjectSchema.parse({ type: 'trabajo', name: '  Landing  ' })).toEqual({
      type: 'trabajo',
      name: 'Landing'
    })
  })

  it('requires "Para qué" in study projects', () => {
    const result = createProjectSchema.safeParse({ type: 'estudio', name: 'Inglés', purpose: '  ' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0]).toMatchObject({
      path: ['purpose'],
      message: 'En estudio, escribí para qué'
    })
  })

  it('rejects blank names and unknown types', () => {
    expect(createProjectSchema.safeParse({ type: 'trabajo', name: '   ' }).success).toBe(false)
    expect(createProjectSchema.safeParse({ type: 'plata', name: 'X' }).success).toBe(false)
  })
})

describe('daySchema', () => {
  it('accepts real days only', () => {
    expect(daySchema.safeParse('2026-12-25').success).toBe(true)
    expect(daySchema.safeParse('2026-02-30').success).toBe(false)
    expect(daySchema.safeParse('2026-12-25T00:00:00Z').success).toBe(false)
  })
})

describe('task schemas', () => {
  it('validates durations', () => {
    expect(
      createTaskSchema.safeParse({ projectId: null, title: 'X', estimatedMinutes: 30 }).success
    ).toBe(true)
    expect(updateTaskSchema.safeParse({ estimatedMinutes: 0 }).success).toBe(false)
    expect(updateTaskSchema.safeParse({ estimatedMinutes: 1.5 }).success).toBe(false)
  })

  it('rejects ids that are not positive integers', () => {
    expect(createTaskSchema.safeParse({ projectId: -1, title: 'X' }).success).toBe(false)
  })
})
