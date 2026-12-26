import { useEffect, useRef, useState } from 'react'
import { Button } from '@renderer/components/ui/button'
import { dismissUndoNotice, requestUndo, useUndoNotice } from '@renderer/lib/undo'

const OFFER_MS = 8000
const RESULT_MS = 4000

/**
 * "Tarea borrada · Deshacer" at the bottom for 8 seconds. The countdown stops while the
 * mouse or the focus is on it (DESIGN.md §3.3). Ctrl+Z does the same as the button.
 */
export function UndoNotice(): React.JSX.Element {
  const notice = useUndoNotice()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const remaining = useRef(OFFER_MS)
  const paused = hovered || focused

  // A new notice starts a fresh countdown.
  useEffect(() => {
    remaining.current = notice?.canUndo ? OFFER_MS : RESULT_MS
  }, [notice])

  useEffect(() => {
    if (!notice || paused) return
    const startedAt = Date.now()
    const timer = window.setTimeout(() => dismissUndoNotice(notice.id), remaining.current)
    return () => {
      window.clearTimeout(timer)
      remaining.current -= Date.now() - startedAt
    }
  }, [notice, paused])

  // Always in the page so screen readers hear each new message.
  return (
    <div
      role="status"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-6"
    >
      {notice && (
        <div
          key={notice.id}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          className="pointer-events-auto flex max-w-xl items-center gap-4 rounded-[var(--radius)] border border-input bg-background py-1 shadow-[var(--shadow-overlay)] pr-1 pl-4"
        >
          <p>{notice.message}</p>
          {notice.canUndo && (
            <Button
              onClick={() => {
                setFocused(false)
                requestUndo()
              }}
            >
              Deshacer
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
