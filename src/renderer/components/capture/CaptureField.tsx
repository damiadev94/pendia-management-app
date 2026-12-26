import { useId, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { ProjectSummary } from '@shared/types'
import {
  describeUnderstood,
  matchProjects,
  mentionAtCaret,
  mentionFor,
  understandCapture
} from '@renderer/lib/capture'
import { cn } from '@renderer/lib/utils'

interface CaptureFieldProps {
  value: string
  onChange: (value: string) => void
  /** Enter with the "@" list closed. */
  onSubmit: () => void
  /** Esc with the "@" list closed. */
  onEscape?: () => void
  today: string
  projects: ProjectSummary[]
  inputRef: RefObject<HTMLInputElement | null>
  label: ReactNode
  /** Hide the label visually (the capture window has no room for it); it stays for screen readers. */
  labelHidden?: boolean
  large?: boolean
  /** The "@" list takes room instead of floating over what follows (the capture window grows). */
  listInFlow?: boolean
  /** On the same line as the help, at the right. */
  helpAside?: ReactNode
  /** Shown under the field, after the help, e.g. an error. */
  footer?: ReactNode
}

const HELP = '@proyecto, mañana, 30m'

/**
 * One line of text plus what the app understood. Typing "@" opens a list of projects
 * (ARIA combobox): arrows move, Enter or Tab picks, Esc closes the list.
 */
export function CaptureField({
  value,
  onChange,
  onSubmit,
  onEscape,
  today,
  projects,
  inputRef,
  label,
  labelHidden = false,
  large = false,
  listInFlow = false,
  helpAside,
  footer
}: CaptureFieldProps): React.JSX.Element {
  const id = useId()
  const [caret, setCaret] = useState(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const [listDismissed, setListDismissed] = useState(false)
  // Where the caret goes after picking a project, applied right after React writes the value.
  const pendingCaret = useRef<number | null>(null)

  useLayoutEffect(() => {
    if (pendingCaret.current === null) return
    inputRef.current?.setSelectionRange(pendingCaret.current, pendingCaret.current)
    pendingCaret.current = null
  }, [value, inputRef])

  const mention = mentionAtCaret(value, caret)
  const options = mention ? matchProjects(mention.query, projects) : []
  const listOpen = !listDismissed && mention !== null && options.length > 0
  const active = Math.min(activeIndex, options.length - 1)
  const understood = describeUnderstood(understandCapture(value, today, projects))

  function pick(project: ProjectSummary): void {
    if (!mention) return
    const before = value.slice(0, mention.start)
    const after = value.slice(caret).replace(/^\S*/, '')
    const inserted = `${mentionFor(project.name)} `
    const next = `${before}${inserted}${after.trimStart()}`
    const nextCaret = before.length + inserted.length
    pendingCaret.current = nextCaret
    onChange(next)
    setCaret(nextCaret)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>): void {
    if (listOpen) {
      const option = options[active]
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault()
        const step = event.key === 'ArrowDown' ? 1 : -1
        setActiveIndex((active + step + options.length) % options.length)
        return
      }
      if ((event.key === 'Enter' || event.key === 'Tab') && option) {
        event.preventDefault()
        pick(option)
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        setListDismissed(true)
        return
      }
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      onSubmit()
    } else if (event.key === 'Escape' && onEscape) {
      event.preventDefault()
      onEscape()
    }
  }

  const listId = `${id}-projects`
  const describedBy = `${id}-understood ${id}-help`

  return (
    <div className="grid gap-2">
      <label htmlFor={id} className={cn('font-medium', labelHidden && 'sr-only')}>
        {label}
      </label>
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={listOpen}
          aria-controls={listId}
          aria-activedescendant={listOpen ? `${listId}-${active}` : undefined}
          aria-describedby={describedBy}
          autoComplete="off"
          spellCheck
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
            setCaret(event.target.selectionStart ?? event.target.value.length)
            setActiveIndex(0)
            setListDismissed(false)
          }}
          onSelect={(event) => setCaret(event.currentTarget.selectionStart ?? 0)}
          onKeyDown={handleKeyDown}
          onBlur={() => setListDismissed(true)}
          onFocus={() => setListDismissed(false)}
          className={cn(
            'w-full min-w-0 rounded-[var(--radius)] border border-input bg-background px-3 placeholder:text-muted-foreground',
            large ? 'h-12 text-top-task' : 'h-control'
          )}
        />
        <ul
          id={listId}
          role="listbox"
          aria-label="Proyectos"
          hidden={!listOpen}
          className={cn(
            'mt-1 max-h-60 overflow-y-auto rounded-[var(--radius)] border border-border bg-background py-1',
            !listInFlow && 'absolute inset-x-0 top-full z-10'
          )}
        >
          {listOpen &&
            options.map((project, index) => (
              <li
                key={project.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                // mousedown, not click: the input must not lose focus first.
                onMouseDown={(event) => {
                  event.preventDefault()
                  pick(project)
                }}
                className={cn(
                  'cursor-default px-3 py-2 break-words',
                  index === active && 'bg-surface font-medium'
                )}
              >
                {project.name}
              </li>
            ))}
        </ul>
      </div>
      <p id={`${id}-understood`} hidden={understood === null} className="text-secondary">
        {understood}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p id={`${id}-help`} className="text-secondary text-muted-foreground">
          {HELP}
        </p>
        {helpAside}
      </div>
      {footer}
    </div>
  )
}
