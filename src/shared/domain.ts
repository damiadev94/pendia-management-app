// Domain values shared by the database schema (main) and the Zod schemas (shared).

export const PROJECT_TYPES = ['trabajo', 'propio', 'estudio'] as const
export type ProjectType = (typeof PROJECT_TYPES)[number]

export const PROJECT_STATUS = ['activo', 'pausado', 'terminado'] as const
export type ProjectStatus = (typeof PROJECT_STATUS)[number]

/** Rule R2: at most this many top tasks per day, done ones included. */
export const MAX_TOP_TASKS_PER_DAY = 3
