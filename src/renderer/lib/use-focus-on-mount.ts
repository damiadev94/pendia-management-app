import { useEffect, useRef, type RefObject } from 'react'

/**
 * Moves focus to the screen title when a screen opens, so keyboard and screen readers start
 * there. Only then: `enabled` counts as it was on opening, so a later change (an empty project
 * getting its first tasks) never takes the focus away from where the person is.
 */
export function useFocusOnMount(ref: RefObject<HTMLElement | null>, enabled = true): void {
  const enabledOnMount = useRef(enabled)
  useEffect(() => {
    if (enabledOnMount.current) ref.current?.focus({ preventScroll: true })
  }, [ref])
}
