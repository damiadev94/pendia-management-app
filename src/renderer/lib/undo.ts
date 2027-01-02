import { useSyncExternalStore } from 'react'
import { callApi } from './api'

// The undo notice (DESIGN.md §3.3). The server keeps what can be undone; this store only holds
// what the notice shows. A tiny external store, like the error notices.

export interface UndoNoticeState {
  id: number
  message: string
  /** True while "Deshacer" makes sense; false for the result ("Deshecho: …"). */
  canUndo: boolean
}

let current: UndoNoticeState | null = null
let nextId = 1
const listeners = new Set<() => void>()
let afterUndo: () => void = () => undefined

function set(next: UndoNoticeState | null): void {
  current = next
  for (const listener of listeners) listener()
}

export function offerUndo(message: string): void {
  set({ id: nextId++, message, canUndo: true })
}

export function dismissUndoNotice(id: number): void {
  if (current?.id === id) set(null)
}

/** Called once by the app: what to refresh after undoing. */
export function onUndone(refresh: () => void): void {
  afterUndo = refresh
}

export function requestUndo(): void {
  callApi('undo:last', {})
    .then(({ message }) => {
      set({ id: nextId++, message, canUndo: false })
      afterUndo()
    })
    .catch((error: unknown) => {
      // "No hay nada para deshacer." or the reason it failed: shown in the same place.
      set({
        id: nextId++,
        message: error instanceof Error ? error.message : String(error),
        canUndo: false
      })
    })
}

export function useUndoNotice(): UndoNoticeState | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => current
  )
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (target instanceof HTMLTextAreaElement) return true
  if (target instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'button', 'submit'].includes(target.type)
  }
  return false
}
