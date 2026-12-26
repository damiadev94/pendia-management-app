import { useRef, useState } from 'react'
import { Trash2Icon } from 'lucide-react'
import { plural } from '@shared/format'
import type { ProjectItem } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { useWrite } from '@renderer/queries/projects'

interface DeleteStageButtonProps {
  stage: ProjectItem
  /** Called right before deleting, to move focus. */
  onDeleting?: () => void
}

/**
 * Deletes an estadio. With subtasks it asks first and says what it takes with it
 * (DESIGN.md §3.4); an empty one goes at once, like any task. Both can be undone.
 */
export function DeleteStageButton({
  stage,
  onDeleting
}: DeleteStageButtonProps): React.JSX.Element {
  const remove = useWrite('tasks:delete')
  const [open, setOpen] = useState(false)
  const deleted = useRef(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const subtaskCount = stage.subtasks.length

  function deleteNow(): void {
    deleted.current = true
    onDeleting?.()
    remove.mutate({ taskId: stage.id }, { onSettled: () => setOpen(false) })
  }

  return (
    <>
      <Button
        ref={triggerRef}
        variant="ghost"
        size="icon"
        data-focus-slot="delete"
        aria-label={`Borrar «${stage.title}»`}
        onClick={() => (subtaskCount === 0 ? deleteNow() : setOpen(true))}
      >
        <Trash2Icon aria-hidden />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            // Cancelled: back to the button. Deleted: the list moves focus (onDeleting).
            if (!deleted.current) triggerRef.current?.focus()
          }}
        >
          <div className="grid gap-2">
            <DialogTitle>¿Borrar «{stage.title}»?</DialogTitle>
            <DialogDescription>
              Se {subtaskCount === 1 ? 'borra' : 'borran'} también{' '}
              {plural(subtaskCount, 'subtarea', 'subtareas')}.
            </DialogDescription>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancelar</Button>
            </DialogClose>
            <Button variant="destructive" disabled={remove.isPending} onClick={deleteNow}>
              Borrar estadio
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
