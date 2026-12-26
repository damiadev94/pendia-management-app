import { useId, useRef, useState, type RefObject } from 'react'
import { useQuery } from '@tanstack/react-query'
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
import { PROJECT_STATUS_LABEL } from '@renderer/lib/labels'
import { useWrite } from '@renderer/queries/projects'

interface CopyStagesDialogProps {
  projectId: number
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Where focus goes back when the dialog closes. */
  returnFocusTo: RefObject<HTMLElement | null>
}

/**
 * "Copiar estadios de…" (R10): picks another project and copies its estadios, with their
 * subtasks, to the end of this one. The copies start pending; it can be undone.
 */
export function CopyStagesDialog({
  projectId,
  open,
  onOpenChange,
  returnFocusTo
}: CopyStagesDialogProps): React.JSX.Element {
  const sources = useQuery({
    queryKey: ['projects', 'stage-sources', projectId],
    queryFn: () => callApi('projects:stageSources', { projectId }),
    enabled: open,
    staleTime: 0
  })
  const copy = useWrite('projects:copyStages', { inlineError: true })
  const [chosen, setChosen] = useState<number | null>(null)
  const copied = useRef(false)
  const id = useId()
  const selected = chosen ?? sources.data?.[0]?.id ?? null

  function handleOpenChange(next: boolean): void {
    if (next) copied.current = false
    if (!next) {
      setChosen(null)
      copy.reset()
    }
    onOpenChange(next)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        onCloseAutoFocus={(event) => {
          event.preventDefault()
          // After copying go to "Agregar tarea": the empty-project button that opened this is
          // about to disappear and would take the focus with it.
          const target = returnFocusTo.current
          if (!copied.current && target?.isConnected) target.focus()
          else document.getElementById('add-task')?.focus()
        }}
      >
        <div className="grid gap-2">
          <DialogTitle>Copiar estadios de otro proyecto</DialogTitle>
          <DialogDescription>
            Se agregan al final, con sus subtareas, todas pendientes.
          </DialogDescription>
        </div>

        {!sources.data && <p>Cargando</p>}
        {sources.data && sources.data.length === 0 && (
          <p>Todavía no hay otro proyecto con estadios.</p>
        )}
        {sources.data && sources.data.length > 0 && (
          <fieldset className="grid max-h-80 gap-2 overflow-y-auto">
            <legend className="sr-only">Proyecto del que copiar</legend>
            {sources.data.map((source) => (
              <label
                key={source.id}
                className="flex cursor-default items-start gap-3 rounded-[var(--radius)] border border-border p-3 has-[:checked]:border-input has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <input
                  type="radio"
                  name={`${id}-source`}
                  value={source.id}
                  checked={selected === source.id}
                  onChange={() => setChosen(source.id)}
                  className="mt-1 size-4 accent-primary"
                />
                <span className="grid min-w-0 gap-1">
                  <span className="font-medium break-words">
                    {source.name}
                    {source.status !== 'activo' && (
                      <span className="font-normal text-muted-foreground">
                        {' '}
                        ({PROJECT_STATUS_LABEL[source.status].toLowerCase()})
                      </span>
                    )}
                  </span>
                  <span className="text-secondary break-words text-muted-foreground">
                    {source.stageTitles.join(', ')}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        )}

        {copy.error && (
          <p role="alert" className="text-destructive">
            {copy.error.message}
          </p>
        )}

        <DialogFooter>
          <DialogClose asChild>
            <Button>Cancelar</Button>
          </DialogClose>
          <Button
            variant="primary"
            disabled={selected === null || copy.isPending}
            onClick={() => {
              if (selected === null) return
              copy.mutate(
                { projectId, sourceProjectId: selected },
                {
                  onSuccess: () => {
                    copied.current = true
                    handleOpenChange(false)
                  }
                }
              )
            }}
          >
            Copiar estadios
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
