import { useSyncExternalStore } from 'react'

// Whether to show the app or the login. Only a hint for the first paint: the server decides
// on every request, and a 401 brings the login back.

const STORAGE_KEY = 'pendia:sesion'
const listeners = new Set<() => void>()
let signedIn = readHint()

function readHint(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function setSignedIn(next: boolean): void {
  if (next === signedIn) return
  signedIn = next
  try {
    if (next) localStorage.setItem(STORAGE_KEY, '1')
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Without storage the app still works: it asks for the login on every visit.
  }
  for (const listener of listeners) listener()
}

export function useSignedIn(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    () => signedIn
  )
}
