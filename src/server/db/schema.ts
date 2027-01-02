// Etapa 1: Captura + Hoy + Proyectos.
// Convenciones:
//   - Días ("vence el 15"): texto local YYYY-MM-DD. Un día no tiene huso horario.
//   - Instantes ("se completó a las..."): entero, milisegundos UTC.
//   - Duraciones: minutos enteros.
import { sql } from 'drizzle-orm'
import {
  check,
  index,
  integer,
  sqliteTable,
  text,
  type AnySQLiteColumn
} from 'drizzle-orm/sqlite-core'
import { PROJECT_STATUS, PROJECT_TYPES, TASK_KINDS } from '../../shared/domain'

// Drizzle column builder types are long generics; inferring them keeps the column types exact.
/* eslint-disable @typescript-eslint/explicit-function-return-type */
const instante = (nombre: string) => integer(nombre, { mode: 'timestamp_ms' })
const creado = () =>
  instante('created_at')
    .notNull()
    .$defaultFn(() => new Date())
/* eslint-enable @typescript-eslint/explicit-function-return-type */

export { PROJECT_STATUS, PROJECT_TYPES, TASK_KINDS }

export const projects = sqliteTable(
  'projects',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    type: text('type', { enum: PROJECT_TYPES }).notNull(),
    status: text('status', { enum: PROJECT_STATUS }).notNull().default('activo'),
    name: text('name').notNull(),
    purpose: text('purpose'), // "Para qué": obligatorio en estudio (se valida con Zod)
    notes: text('notes').notNull().default(''),
    dueDate: text('due_date'),
    // Proyecto continuo ("Publicaciones de Instagram"): no tiene cierre, así que tampoco fecha.
    // Sin CHECK a propósito: en SQLite agregar uno obliga a recrear la tabla, y borrar la
    // vieja arrastra sus tareas por la cascada. La regla R9 la cuida el servicio.
    ongoing: integer('ongoing', { mode: 'boolean' }).notNull().default(false),
    estimatedMinutes: integer('estimated_minutes'),
    createdAt: creado()
  },
  (t) => [
    index('projects_status_idx').on(t.status, t.type),
    check('projects_type_ok', sql`${t.type} in ('trabajo','propio','estudio')`),
    check('projects_status_ok', sql`${t.status} in ('activo','pausado','terminado')`),
    check('projects_name_ok', sql`length(trim(${t.name})) > 0`),
    check('projects_minutes_ok', sql`${t.estimatedMinutes} is null or ${t.estimatedMinutes} > 0`)
  ]
)

export const tasks = sqliteTable(
  'tasks',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // null = tarea suelta ("pagar internet").
    projectId: integer('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    // R10: 'paso' se hace; 'estadio' agrupa subtareas y se termina solo cuando terminan todas.
    kind: text('kind', { enum: TASK_KINDS }).notNull().default('paso'),
    // null = tarea del proyecto (o suelta). Si no, el estadio al que pertenece esta subtarea.
    parentId: integer('parent_id').references((): AnySQLiteColumn => tasks.id, {
      onDelete: 'cascade'
    }),
    title: text('title').notNull(),
    // Orden entre hermanos (mismo proyecto y mismo estadio). La próxima acción es la primera sin terminar:
    // se calcula, no se guarda, así nunca queda desactualizada.
    position: integer('position').notNull().default(0),
    estimatedMinutes: integer('estimated_minutes'),
    dueDate: text('due_date'), // cuándo vence
    plannedFor: text('planned_for'), // qué día la vas a hacer (pantalla Hoy)
    isTop: integer('is_top', { mode: 'boolean' }).notNull().default(false), // prioridad del día (R2)
    doneAt: instante('done_at'), // null = pendiente
    createdAt: creado()
  },
  (t) => [
    index('tasks_project_idx').on(t.projectId, t.doneAt, t.position),
    index('tasks_planned_idx').on(t.plannedFor),
    index('tasks_parent_idx').on(t.parentId, t.doneAt, t.position),
    check('tasks_kind_ok', sql`${t.kind} in ('paso','estadio')`),
    // Un estadio no se planifica, no se prioriza, no tiene duración propia ni padre.
    check(
      'tasks_stage_shape',
      sql`${t.kind} = 'paso' or (${t.plannedFor} is null and ${t.isTop} = 0 and ${t.estimatedMinutes} is null and ${t.parentId} is null)`
    ),
    // Estadios y subtareas siempre cuelgan de un proyecto.
    check(
      'tasks_stage_in_project',
      sql`(${t.kind} = 'paso' and ${t.parentId} is null) or ${t.projectId} is not null`
    ),
    check('tasks_title_ok', sql`length(trim(${t.title})) > 0`),
    check('tasks_minutes_ok', sql`${t.estimatedMinutes} is null or ${t.estimatedMinutes} > 0`),
    // Una prioridad siempre pertenece a un día.
    check('tasks_top_has_day', sql`${t.isTop} = 0 or ${t.plannedFor} is not null`)
  ]
)

// La bandeja guarda el texto tal cual lo escribiste. Si el lector de texto se
// equivoca, no se pierde nada. Los gastos esperan acá hasta la etapa 2.
export const inbox = sqliteTable(
  'inbox',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    rawText: text('raw_text').notNull(),
    createdAt: creado(),
    processedAt: instante('processed_at'), // null = sin ordenar
    taskId: integer('task_id').references(() => tasks.id, { onDelete: 'set null' })
  },
  (t) => [
    index('inbox_pending_idx').on(t.processedAt),
    check('inbox_text_ok', sql`length(trim(${t.rawText})) > 0`)
  ]
)

// Una sola fila (id = 1).
export const settings = sqliteTable(
  'settings',
  {
    id: integer('id').primaryKey().default(1),
    dailyCapacityMinutes: integer('daily_capacity_minutes').notNull().default(360),
    // Del .exe: la web no tiene atajo global. Queda para no recrear la tabla.
    captureShortcut: text('capture_shortcut').notNull().default('Control+Alt+Space'),
    // Estilo visual. Sin CHECK: no obliga a recrear la tabla cuando se sume otro.
    theme: text('theme').notNull().default('vivo')
  },
  (t) => [
    check('settings_single_row', sql`${t.id} = 1`),
    check('settings_capacity_ok', sql`${t.dailyCapacityMinutes} between 30 and 1440`)
  ]
)

// Lo último que se puede deshacer. En Vercel cada pedido puede caer en otra instancia, así que
// no alcanza con tenerlo en memoria. Una sola fila (id = 1).
export const undoEntry = sqliteTable('undo_entry', {
  id: integer('id').primaryKey().default(1),
  message: text('message').notNull(),
  snapshot: text('snapshot').notNull() // JSON de Snapshot (services/undo.ts)
})

// Copia diaria de los datos, como las que hacía el .exe en datos/copias. Se guardan 14.
export const backups = sqliteTable('backups', {
  day: text('day').primaryKey(),
  content: text('content').notNull(), // JSON de BackupData (services/backup.ts)
  createdAt: creado()
})

// Login (Better Auth). Los nombres de las propiedades los define la librería.
export const authUser = sqliteTable('auth_user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
  image: text('image'),
  createdAt: instante('created_at').notNull(),
  updatedAt: instante('updated_at').notNull()
})

export const authSession = sqliteTable('auth_session', {
  id: text('id').primaryKey(),
  token: text('token').notNull().unique(),
  userId: text('user_id')
    .notNull()
    .references(() => authUser.id, { onDelete: 'cascade' }),
  expiresAt: instante('expires_at').notNull(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  createdAt: instante('created_at').notNull(),
  updatedAt: instante('updated_at').notNull()
})

export const authAccount = sqliteTable('auth_account', {
  id: text('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: text('user_id')
    .notNull()
    .references(() => authUser.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: instante('access_token_expires_at'),
  refreshTokenExpiresAt: instante('refresh_token_expires_at'),
  scope: text('scope'),
  password: text('password'), // hash, nunca el texto
  createdAt: instante('created_at').notNull(),
  updatedAt: instante('updated_at').notNull()
})

export const authVerification = sqliteTable('auth_verification', {
  id: text('id').primaryKey(),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: instante('expires_at').notNull(),
  createdAt: instante('created_at').notNull(),
  updatedAt: instante('updated_at').notNull()
})

// Intentos de ingreso: en la base, porque la memoria no se comparte entre instancias.
export const authRateLimit = sqliteTable('auth_rate_limit', {
  id: text('id').primaryKey(),
  key: text('key').notNull().unique(),
  count: integer('count').notNull(),
  lastRequest: integer('last_request').notNull()
})

export type Project = typeof projects.$inferSelect
export type NewProject = typeof projects.$inferInsert
export type Task = typeof tasks.$inferSelect
export type NewTask = typeof tasks.$inferInsert
export type InboxItem = typeof inbox.$inferSelect
export type Settings = typeof settings.$inferSelect
