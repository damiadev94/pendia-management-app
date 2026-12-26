// Error codes that reach the renderer. Domain codes come from the services;
// INVALID_INPUT from Zod in ipc.ts; UNEXPECTED from anything else.

export type DomainErrorCode =
  | 'NOT_FOUND'
  | 'TOP_LIMIT_REACHED'
  | 'PURPOSE_REQUIRED'
  | 'ONGOING_HAS_NO_DATE'
  | 'TASK_ALREADY_DONE'
  | 'STALE_ORDER'
  | 'INBOX_ALREADY_SORTED'
  | 'SHORTCUT_INVALID'
  | 'SHORTCUT_TAKEN'
  | 'NOTHING_TO_UNDO'
  | 'STAGE_RULE'

export type AppErrorCode = DomainErrorCode | 'INVALID_INPUT' | 'UNEXPECTED'

export interface AppErrorPayload {
  code: AppErrorCode
  /** User-facing, in Spanish: what happened and what to do. */
  message: string
}

export type IpcResult<T> = { ok: true; data: T } | { ok: false; error: AppErrorPayload }

/** Thrown in the renderer when a channel answers with an error. */
export class AppError extends Error {
  readonly code: AppErrorCode

  constructor(payload: AppErrorPayload) {
    super(payload.message)
    this.name = 'AppError'
    this.code = payload.code
  }
}
