import { useEffect, useRef, useState } from 'react'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  SheetContent
} from '@renderer/components/ui/dialog'
import { useInbox } from '@renderer/queries/inbox'
import { useProjects } from '@renderer/queries/projects'
import { InboxNoteForm } from './InboxNoteForm'

interface InboxSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** "Bandeja, 3 sin ordenar": one note at a time, oldest first. */
export function InboxSheet({ open, onOpenChange }: InboxSheetProps): React.JSX.Element {
  const { data: notes = [] } = useInbox()
  const { data: projects = [] } = useProjects('activo')
  const [index, setIndex] = useState(0)
  const emptyRef = useRef<HTMLParagraphElement>(null)

  const current = notes.length > 0 ? notes[Math.min(index, notes.length - 1)] : undefined
  const position = current ? notes.indexOf(current) + 1 : 0

  // When the last note is sorted, focus lands on the message instead of being lost.
  useEffect(() => {
    if (open && notes.length === 0) emptyRef.current?.focus()
  }, [open, notes.length])

  const label = notes.length === 0 ? 'Bandeja' : `Bandeja, ${notes.length} sin ordenar`

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setIndex(0)
        onOpenChange(next)
      }}
    >
      <DialogTrigger asChild>
        <Button>{label}</Button>
      </DialogTrigger>
      <SheetContent>
        <div className="grid gap-1 pr-8">
          <DialogTitle>Bandeja</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            {current ? `${position} de ${notes.length}` : 'Lo que anotaste, para ordenar.'}
          </DialogDescription>
        </div>
        {current ? (
          <InboxNoteForm
            key={current.id}
            note={current}
            projects={projects}
            isLast={notes.length === 1}
            onSkip={() => {
              if (notes.length === 1) onOpenChange(false)
              else setIndex(position % notes.length)
            }}
          />
        ) : (
          <p ref={emptyRef} tabIndex={-1} className="outline-none">
            No hay nada por ordenar.
          </p>
        )}
      </SheetContent>
    </Dialog>
  )
}
