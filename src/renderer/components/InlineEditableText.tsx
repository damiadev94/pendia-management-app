import { useEffect, useRef, useState } from 'react'
import { cn } from '@renderer/lib/utils'

interface InlineEditableTextProps {
  value: string
  /** Accessible name, e.g. "Nombre del proyecto". */
  label: string
  onSave: (value: string) => void
  maxLength?: number
  className?: string
  'data-focus-slot'?: string
}

/**
 * Text that edits in place: looks like text, behaves like a field.
 * A textarea that grows with its content, so long names wrap instead of being cut
 * (DESIGN.md §10). Enter or leaving the field saves; Esc restores. Blank is never saved.
 */
export function InlineEditableText({
  value,
  label,
  onSave,
  maxLength,
  className,
  ...rest
}: InlineEditableTextProps): React.JSX.Element {
  const [draft, setDraft] = useState(value)
  const fieldRef = useRef<HTMLTextAreaElement>(null)

  // Follow outside changes, but never overwrite what is being typed.
  useEffect(() => {
    if (document.activeElement !== fieldRef.current) setDraft(value)
  }, [value])

  function commit(): void {
    const trimmed = draft.replace(/\s+/g, ' ').trim()
    if (trimmed.length === 0) {
      setDraft(value)
      return
    }
    if (trimmed !== value) onSave(trimmed)
    setDraft(trimmed)
  }

  return (
    <textarea
      ref={fieldRef}
      aria-label={label}
      rows={1}
      value={draft}
      maxLength={maxLength}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
        } else if (event.key === 'Escape') {
          event.preventDefault()
          setDraft(value)
        }
      }}
      className={cn(
        'field-sizing-content w-full min-w-0 resize-none overflow-hidden rounded-[var(--radius)] border border-transparent bg-transparent px-2 py-1.5 break-words hover:border-input focus:border-input',
        className
      )}
      {...rest}
    />
  )
}
