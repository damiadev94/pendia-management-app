import { useCallback, useEffect, useRef, useState } from 'react'
import { Textarea } from '@renderer/components/ui/textarea'
import { useWrite } from '@renderer/queries/projects'

const SAVE_DELAY_MS = 700

/** Notes save themselves: shortly after typing stops, on leaving the field and on leaving the screen. */
export function ProjectNotes({
  projectId,
  notes
}: {
  projectId: number
  notes: string
}): React.JSX.Element {
  const [draft, setDraft] = useState(notes)
  const { mutate } = useWrite('projects:update')
  const lastSaved = useRef(notes)
  const pending = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const value = pending.current
    pending.current = null
    if (value === null || value === lastSaved.current) return
    const previous = lastSaved.current
    lastSaved.current = value
    // On failure the notice tells what happened; the next edit or blur tries again.
    mutate(
      { projectId, changes: { notes: value } },
      {
        onError: () => {
          lastSaved.current = previous
          pending.current ??= value
        }
      }
    )
  }, [mutate, projectId])

  // Save what is pending when the screen closes.
  const flushOnUnmount = useRef(flush)
  useEffect(() => {
    flushOnUnmount.current = flush
  }, [flush])
  useEffect(() => () => flushOnUnmount.current(), [])

  function change(value: string): void {
    setDraft(value)
    pending.current = value
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, SAVE_DELAY_MS)
  }

  return (
    <section aria-labelledby="notes-title" className="grid gap-2">
      <h2 id="notes-title" className="text-section font-semibold">
        <label htmlFor="project-notes">Notas</label>
      </h2>
      <Textarea
        id="project-notes"
        value={draft}
        maxLength={20000}
        onChange={(event) => change(event.target.value)}
        onBlur={flush}
        className="min-h-48"
      />
    </section>
  )
}
