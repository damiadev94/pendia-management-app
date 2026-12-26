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
  onComplete: () => void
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
        'flex min-h-row items-center gap-2 border-b border-border bg-background py-1',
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
        checked={false}
        onCheckedChange={onComplete}
        aria-label={`Completar «${task.title}»`}
      />

      <div className="flex min-w-0 flex-1 items-center gap-2">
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
    </li>
  )
}
