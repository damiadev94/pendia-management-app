import { z } from 'zod'
import { PROJECT_STATUS, PROJECT_TYPES, TASK_KINDS, THEMES } from './domain'
import { parseLocalDay } from './dates'

// Input schemas: ipc.ts parses with these before calling a service (CLAUDE.md "Zod en los límites").
// Messages are user-facing, in Spanish.

function isRealDay(value: string): boolean {
  try {
    parseLocalDay(value)
    return true
  } catch {
    // parseLocalDay throws only for malformed or impossible dates, which is exactly "not a day".
    return false
  }
}

export const idSchema = z.number().int().positive()

export const daySchema = z.string().refine(isRealDay, 'Fecha inválida')

const minutesSchema = z
  .number()
  .int('Escribí minutos enteros')
  .positive('La duración tiene que ser mayor a cero')
  .max(1440, 'Una tarea no puede durar más de un día')

const projectNameSchema = z.string().trim().min(1, 'Escribí un nombre').max(200, 'Nombre muy largo')
const purposeSchema = z.string().trim().max(500, 'Texto muy largo')
const taskTitleSchema = z.string().trim().min(1, 'Escribí la tarea').max(500, 'Texto muy largo')

export const projectTypeSchema = z.enum(PROJECT_TYPES)
export const projectStatusSchema = z.enum(PROJECT_STATUS)
export const taskKindSchema = z.enum(TASK_KINDS)

/** "Nuevo proyecto" asks for name, type and whether it ends; study projects also need "Para qué". */
export const createProjectSchema = z
  .object({
    type: projectTypeSchema,
    name: projectNameSchema,
    purpose: purposeSchema.optional(),
    ongoing: z.boolean().optional()
  })
  .refine((input) => input.type !== 'estudio' || (input.purpose ?? '').length > 0, {
    path: ['purpose'],
    message: 'En estudio, escribí para qué'
  })
export type CreateProjectInput = z.output<typeof createProjectSchema>

export const updateProjectSchema = z
  .object({
    name: projectNameSchema,
    notes: z.string().max(20000, 'Notas muy largas'),
    dueDate: daySchema.nullable(),
    purpose: purposeSchema.nullable()
  })
  .partial()
export type UpdateProjectInput = z.output<typeof updateProjectSchema>

export const createTaskSchema = z.object({
  projectId: idSchema.nullable(),
  /** Default 'paso'. An estadio needs a project and takes no day nor duration. */
  kind: taskKindSchema.optional(),
  /** The estadio a subtask goes into; it must belong to projectId. */
  parentId: idSchema.nullable().optional(),
  title: taskTitleSchema,
  estimatedMinutes: minutesSchema.nullable().optional(),
  dueDate: daySchema.nullable().optional(),
  plannedFor: daySchema.nullable().optional()
})
export type CreateTaskInput = z.output<typeof createTaskSchema>

export const updateTaskSchema = z
  .object({
    title: taskTitleSchema,
    estimatedMinutes: minutesSchema.nullable(),
    dueDate: daySchema.nullable()
  })
  .partial()
export type UpdateTaskInput = z.output<typeof updateTaskSchema>

/** "Copiar estadios de…": the estadios of source, with their subtasks, go to target. */
export const copyStagesSchema = z
  .object({ projectId: idSchema, sourceProjectId: idSchema })
  .refine((input) => input.projectId !== input.sourceProjectId, {
    path: ['sourceProjectId'],
    message: 'Elegí otro proyecto'
  })
export type CopyStagesInput = z.output<typeof copyStagesSchema>

export const moveDirectionSchema = z.enum(['up', 'down'])
export type MoveDirection = z.output<typeof moveDirectionSchema>

/** Capture accepts anything with text; the original is kept as written (R6). */
export const captureSchema = z.object({
  text: z
    .string()
    .max(5000, 'Texto muy largo')
    .refine((text) => text.trim().length > 0, 'Escribí algo')
})

/** Sorting a note: the task as the person confirmed it. */
export const inboxToTaskSchema = z.object({
  inboxId: idSchema,
  task: createTaskSchema
})
export type InboxToTaskInput = z.output<typeof inboxToTaskSchema>

export const shortcutSchema = z.object({
  accelerator: z.string().min(1).max(100)
})

export const themeSchema = z.enum(THEMES)
