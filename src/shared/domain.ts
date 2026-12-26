// Domain values shared by the database schema (main) and the Zod schemas (shared).

export const PROJECT_TYPES = ['trabajo', 'propio', 'estudio'] as const
export type ProjectType = (typeof PROJECT_TYPES)[number]

export const PROJECT_STATUS = ['activo', 'pausado', 'terminado'] as const
export type ProjectStatus = (typeof PROJECT_STATUS)[number]

/** Rule R2: at most this many top tasks per day, done ones included. */
export const MAX_TOP_TASKS_PER_DAY = 3

/**
 * Rule R10: a paso is something to do; an estadio groups subtasks (pasos) and is never done
 * by hand: it is done when all its subtasks are. Only one level: subtasks have no children.
 */
export const TASK_KINDS = ['paso', 'estadio'] as const
export type TaskKind = (typeof TASK_KINDS)[number]

/** Visual styles (DESIGN.md §2). The first one is the default. */
export const THEMES = ['vivo', 'suave', 'clasico'] as const
export type Theme = (typeof THEMES)[number]
