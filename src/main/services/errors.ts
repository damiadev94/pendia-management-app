// Business-rule violations. `message` is shown to the person as is, so it is in Spanish
// and says what to do; `code` lets the UI react without parsing text.

export type DomainErrorCode =
  'NOT_FOUND' | 'TOP_LIMIT_REACHED' | 'PURPOSE_REQUIRED' | 'TASK_ALREADY_DONE' | 'STALE_ORDER'

export class DomainError extends Error {
  readonly code: DomainErrorCode

  constructor(code: DomainErrorCode, message: string) {
    super(message)
    this.name = 'DomainError'
    this.code = code
  }
}

export function projectNotFound(id: number): DomainError {
  return new DomainError('NOT_FOUND', `No encontré el proyecto ${id}. Puede que se haya borrado.`)
}

export function taskNotFound(id: number): DomainError {
  return new DomainError('NOT_FOUND', `No encontré la tarea ${id}. Puede que se haya borrado.`)
}
