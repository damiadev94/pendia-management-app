import { useEffect, useRef, useState } from 'react'
import { cn } from '@renderer/lib/utils'
import { showErrorNotice } from '@renderer/lib/error-notices'

interface DurationFieldProps {
  minutes: number | null
  /** Accessible name, e.g. 'Duración de «Wireframe», en minutos'. */
  label: string
  onSave: (minutes: number | null) => void
}

const MAX_MINUTES = 1440

/** Estimated minutes, edited in place. Empty means "no estimate". */
export function DurationField({ minutes, label, onSave }: DurationFieldProps): React.JSX.Element {
  const [draft, setDraft] = useState(minutes?.toString() ?? '')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (document.activeElement !== inputRef.current) setDraft(minutes?.toString() ?? '')
  }, [minutes])

  function commit(): void {
    const trimmed = draft.trim()
    if (trimmed === '') {
      if (minutes !== null) onSave(null)
      return
    }
    const value = Number(trimmed)
    if (!Number.isInteger(value) || value <= 0 || value > MAX_MINUTES) {
      setDraft(minutes?.toString() ?? '')
      showErrorNotice('La duración va en minutos enteros, entre 1 y 1440. Por ejemplo: 30.')
      return
    }
    if (value !== minutes) onSave(value)
  }

  return (
    <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
      <input
        ref={inputRef}
        aria-label={label}
        inputMode="numeric"
        data-focus-slot="duration"
        value={draft}
        placeholder="—"
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          } else if (event.key === 'Escape') {
            setDraft(minutes?.toString() ?? '')
          }
        }}
        className={cn(
          'h-8 w-14 rounded-[var(--radius)] border border-transparent bg-transparent px-2 text-right tabular-nums text-foreground hover:border-input focus:border-input'
        )}
      />
      <span aria-hidden className="text-secondary">
        min
      </span>
    </span>
  )
}
