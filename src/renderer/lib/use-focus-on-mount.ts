import { useEffect, type RefObject } from 'react'

/** Moves focus to the screen title when a screen opens, so keyboard and screen readers start there. */
export function useFocusOnMount(ref: RefObject<HTMLElement | null>, enabled = true): void {
  useEffect(() => {
    if (enabled) ref.current?.focus({ preventScroll: true })
  }, [ref, enabled])
}
