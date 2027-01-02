import { AppError } from '@shared/errors'
import { parseWithInstants } from '@shared/json'
import type { RpcChannel, RpcInput, RpcOutput, RpcResponse } from '@shared/rpc'
import { setSignedIn } from './session'

let offerUndo: (message: string) => void = () => undefined

/** Called once by the app: where to show that the action just done can be undone. */
export function onUndoOffered(listener: (message: string) => void): void {
  offerUndo = listener
}

/** Calls a server channel; throws AppError with a Spanish message on failure. */
export async function callApi<C extends RpcChannel>(
  channel: C,
  input: RpcInput<C>
): Promise<RpcOutput<C>> {
  const response = await post(`/api/rpc/${channel}`, input)
  if (response.status === 401) {
    setSignedIn(false)
    throw new AppError({ code: 'SIGNED_OUT', message: 'La sesión venció. Volvé a entrar.' })
  }
  if (!response.ok) throw serverError()
  const { result, undoMessage } = parseWithInstants(await response.text()) as RpcResponse<C>
  if (!result.ok) throw new AppError(result.error)
  if (undoMessage) offerUndo(undoMessage)
  return result.data
}

/** Opens the session; throws AppError saying why it could not. */
export async function signIn(email: string, password: string): Promise<void> {
  const response = await post('/api/auth/sign-in/email', { email, password })
  if (response.status === 429) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'Demasiados intentos. Esperá un minuto y probá de nuevo.'
    })
  }
  if (response.status >= 500) throw serverError()
  if (!response.ok) {
    throw new AppError({
      code: 'INVALID_INPUT',
      message: 'El email o la contraseña no coinciden.'
    })
  }
  setSignedIn(true)
}

export async function signOut(): Promise<void> {
  const response = await post('/api/auth/sign-out', {})
  if (!response.ok) throw serverError()
  setSignedIn(false)
}

async function post(path: string, body: unknown): Promise<Response> {
  try {
    return await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    })
  } catch {
    throw new AppError({
      code: 'OFFLINE',
      message: 'No hay conexión con Pendia. Revisá internet y volvé a intentar.'
    })
  }
}

function serverError(): AppError {
  return new AppError({
    code: 'UNEXPECTED',
    message: 'Pendia no respondió bien. Volvé a intentar en un momento.'
  })
}
