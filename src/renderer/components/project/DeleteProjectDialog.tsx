import type { RefObject } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { ProjectRecord } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { callApi } from '@renderer/lib/api'
import { useWrite } from '@renderer/queries/projects'

interface DeleteProjectDialogProps {
  project: ProjectRecord
  open: boolean
  onOpenChange: (open: boolean) => void
  returnFocusTo: RefObject<HTMLButtonElement | null>
  onDeleted: () => void
}

function describeLoss(taskCount: number): string {
  if (taskCount === 0) return 'El proyecto no tiene tareas.'
  if (taskCount === 1) return 'Se borra también 1 tarea.'
  return `Se borran también ${taskCount} tareas.`
}

/** Rule R5: deleting asks first and says what it takes with it. Finishing is the usual way. */
export function DeleteProjectDialog({
  project,
  open,
  onOpenChange,
  returnFocusTo,
  onDeleted
}: DeleteProjectDialogProps): React.JSX.Element {
  const summary = useQuery({
    queryKey: ['projects', 'deletion-summary', project.id],
    queryFn: () => callApi('projects:deletionSummary', { projectId: project.id }),
    enabled: open,
    staleTime: 0
  })
  const remove = useWrite('projects:delete')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          // Opened from a menu item: give focus back to the menu button.
          event.preventDefault()
          returnFocusTo.current?.focus()
        }}
      >
        <div className="grid gap-2">
          <DialogTitle>¿Borrar «{project.name}»?</DialogTitle>
          <DialogDescription>
            {summary.data ? describeLoss(summary.data.taskCount) : 'Cargando'} No se puede deshacer.
            Si ya no lo vas a hacer, también podés terminarlo.
          </DialogDescription>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button>Cancelar</Button>
          </DialogClose>
          <Button
            variant="destructive"
            disabled={!summary.data || remove.isPending}
            onClick={() =>
              remove.mutate(
                { projectId: project.id },
                {
                  onSuccess: () => {
                    onOpenChange(false)
                    onDeleted()
                  }
                }
              )
            }
          >
            Borrar proyecto
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
