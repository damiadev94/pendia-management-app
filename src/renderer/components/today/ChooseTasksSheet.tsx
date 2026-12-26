import { useRef, useState } from 'react'
import { formatDuration } from '@shared/format'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
  SheetContent
} from '@renderer/components/ui/dialog'
import { PROJECT_TYPE_SWATCH } from '@renderer/lib/labels'
import { cn } from '@renderer/lib/utils'
import { useWrite } from '@renderer/queries/projects'
import { useTodayCandidates } from '@renderer/queries/today'

/** "Elegir tareas": the next action of each project, one button each to bring it to today. */
export function ChooseTasksSheet({
  day,
  primary = false
}: {
  day: string
  primary?: boolean
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const { data: candidates } = useTodayCandidates(day, open)
  const plan = useWrite('tasks:plan')
  const listRef = useRef<HTMLUListElement>(null)

  function addToToday(taskId: number, index: number): void {
    plan.mutate(
      { taskId, day },
      {
        // The row disappears; keep the keyboard in the list.
        onSuccess: () => {
          requestAnimationFrame(() => {
            const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('button')
            const next = buttons?.[Math.min(index, (buttons?.length ?? 1) - 1)]
            next?.focus()
          })
        }
      }
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant={primary ? 'primary' : 'secondary'}>Elegir tareas</Button>
      </DialogTrigger>
      <SheetContent>
        <div className="grid gap-1 pr-8">
          <DialogTitle>Elegir tareas para hoy</DialogTitle>
          <DialogDescription className="text-muted-foreground">
            La próxima acción de cada proyecto.
          </DialogDescription>
        </div>
        {candidates && candidates.length === 0 && (
          <p>No hay más tareas para agregar. Las próximas acciones ya están en Hoy.</p>
        )}
        {candidates && candidates.length > 0 && (
          <ul ref={listRef} className="border-t border-border">
            {candidates.map((task, index) => (
              <li
                key={task.id}
                className="flex min-h-row items-center gap-3 border-b border-border py-2"
              >
                <div className="min-w-0 flex-1">
                  <p className="break-words">{task.title}</p>
                  <p className="flex flex-wrap items-center gap-x-3 text-secondary text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      {task.project && (
                        <span
                          aria-hidden
                          className={cn(
                            'size-2 rounded-[var(--radius-swatch)]',
                            PROJECT_TYPE_SWATCH[task.project.type]
                          )}
                        />
                      )}
                      {task.project ? task.project.name : 'Sin proyecto'}
                      {task.stage && ` › ${task.stage.title}`}
                    </span>
                    {task.estimatedMinutes !== null && (
                      <span>{formatDuration(task.estimatedMinutes)}</span>
                    )}
                  </p>
                </div>
                <Button
                  aria-label={`Agregar «${task.title}»`}
                  onClick={() => addToToday(task.id, index)}
                >
                  Agregar
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SheetContent>
    </Dialog>
  )
}
