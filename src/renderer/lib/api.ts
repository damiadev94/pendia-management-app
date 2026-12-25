import { AppError } from '@shared/errors'
import type { IpcChannel, IpcInput, IpcOutput } from '@shared/ipc'

/** Calls a main-process channel; throws AppError with a Spanish message on failure. */
export async function callApi<C extends IpcChannel>(
  channel: C,
  input: IpcInput<C>
): Promise<IpcOutput<C>> {
  const call = window.api[channel] as (input: IpcInput<C>) => ReturnType<(typeof window.api)[C]>
  const result = await call(input)
  if (!result.ok) throw new AppError(result.error)
  return result.data as IpcOutput<C>
}
