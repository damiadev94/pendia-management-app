import { useSyncExternalStore } from 'react'

// Fixed error notices (DESIGN.md §3.7): they stay until the person closes them.
// A tiny external store: no state library needed.

export interface ErrorNotice {
  id: number
  message: string
}

let notices: ErrorNotice[] = []
let nextId = 1
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function showErrorNotice(message: string): void {
  // The same message twice in a row is one notice, not a pile.
  if (notices.some((notice) => notice.message === message)) return
  notices = [...notices, { id: nextId++, message }]
  emit()
}

export function dismissErrorNotice(id: number): void {
  notices = notices.filter((notice) => notice.id !== id)
  emit()
}

export function useErrorNotices(): ErrorNotice[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => notices
  )
}
