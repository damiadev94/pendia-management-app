import { useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVerticalIcon, LayersIcon, Trash2Icon } from 'lucide-react'
import type { MoveDirection } from '@shared/schemas'
import type { TaskRecord } from '@shared/types'
import { InlineEditableText } from '@renderer/components/InlineEditableText'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { useWrite } from '@renderer/queries/projects'
import { cn } from '@renderer/lib/utils'
import { DurationField } from './DurationField'

interface TaskRowProps {
  task: TaskRecord
  isNextAction: boolean
  /** Turns it into an estadio. Absent for subtasks: there is one level only. */
  onConvert?: () => void
  onMove: (direction: MoveDirection) => void
  /** `onFailed` is called if it could not be saved: the row goes back to pending. */
  onComplete: (onFailed: () => void) => void
  onDelete: () => void
}

export function TaskRow({
  task,
  isNextAction,
  onConvert,
  onMove,
  onComplete,
  onDelete
}: TaskRowProps): React.JSX.Element {
  const update = useWrite('tasks:update')
  // Checked at once; the row leaves the list when the server answers.
  const [completing, setCompleting] = useState(false)
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: task.id })

  return (
    <li
      ref={setNodeRef}
      data-task-id={task.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      onKeyDown={(event) => {
        if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
        event.preventDefault()
        // A subtask sits inside its estadio's row: the estadio must not move too.
        event.stopPropagation()
        onMove(event.key === 'ArrowUp' ? 'up' : 'down')
      }}
      className={cn(
        'flex min-h-row items-center gap-2 max-sm:flex-wrap border-b border-border bg-background py-1',
        isDragging && 'relative z-10 border-y border-input'
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        data-focus-slot="handle"
        aria-label={`Mover «${task.title}»`}
        className="inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-[var(--radius)] text-muted-foreground hover:bg-surface"
        {...attributes}
        {...listeners}
      >
        <GripVerticalIcon className="size-4" aria-hidden />
      </button>

      <Checkbox
        data-focus-slot="checkbox"
        checked={completing}
        onCheckedChange={() => {
          if (completing) return
          setCompleting(true)
          onComplete(() => setCompleting(false))
        }}
        aria-label={`Completar «${task.title}»`}
      />

      {/* On a phone the title takes the first line and the controls go under it. */}
      <div className="flex min-w-0 flex-1 items-center gap-2 max-sm:basis-[calc(100%-4.5rem)]">
        <InlineEditableText
          value={task.title}
          label="Tarea"
          maxLength={500}
          data-focus-slot="title"
          onSave={(title) => update.mutate({ taskId: task.id, changes: { title } })}
        />
        {isNextAction && (
          <span className="shrink-0 rounded-[4px] border border-input px-2 text-secondary font-medium">
            Próxima
          </span>
        )}
      </div>

      <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-end">
        <DurationField
          minutes={task.estimatedMinutes}
          label={`Duración de «${task.title}», en minutos`}
          onSave={(estimatedMinutes) =>
            update.mutate({ taskId: task.id, changes: { estimatedMinutes } })
          }
        />

        {onConvert && (
          <Button
            variant="ghost"
            size="icon"
            data-focus-slot="convert"
            aria-label={`Convertir «${task.title}» en estadio`}
            title="Convertir en estadio"
            onClick={onConvert}
          >
            <LayersIcon aria-hidden />
          </Button>
        )}

        <Button
          variant="ghost"
          size="icon"
          data-focus-slot="delete"
          aria-label={`Borrar «${task.title}»`}
          onClick={onDelete}
        >
          <Trash2Icon aria-hidden />
        </Button>
      </div>
    </li>
  )
}
