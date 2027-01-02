import { useId, useRef, useState } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronRightIcon, GripVerticalIcon, ListIcon } from 'lucide-react'
import { formatDuration } from '@shared/format'
import type { MoveDirection } from '@shared/schemas'
import type { ProjectItem } from '@shared/types'
import { InlineEditableText } from '@renderer/components/InlineEditableText'
import { Button } from '@renderer/components/ui/button'
import { cn } from '@renderer/lib/utils'
import { useWrite } from '@renderer/queries/projects'
import { AddSubtaskField } from './AddSubtaskField'
import { DeleteStageButton } from './DeleteStageButton'
import { DoneTasks } from './DoneTasks'
import { TaskList } from './TaskList'

interface StageRowProps {
  projectId: number
  stage: ProjectItem
  nextActionId: number | null
  onMove: (direction: MoveDirection) => void
  /** Turns it back into a paso; offered only while it has no subtasks. */
  onConvert: () => void
  /** Called right before it is deleted, to move focus. */
  onDeleting: () => void
}

/**
 * An estadio (R10): a group of subtasks, done when they all are. It has no checkbox, no day
 * and no duration of its own: it shows how many subtasks are done and what is left.
 */
export function StageRow({
  projectId,
  stage,
  nextActionId,
  onMove,
  onConvert,
  onDeleting
}: StageRowProps): React.JSX.Element {
  const update = useWrite('tasks:update')
  const [expanded, setExpanded] = useState(true)
  const addSubtaskRef = useRef<HTMLInputElement>(null)
  const id = useId()
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging
  } = useSortable({ id: stage.id })

  const pending = stage.subtasks.filter((task) => task.doneAt === null)
  const done = stage.subtasks.filter((task) => task.doneAt !== null)
  const pendingMinutes = pending.reduce((sum, task) => sum + (task.estimatedMinutes ?? 0), 0)
  const isEmpty = stage.subtasks.length === 0

  return (
    <li
      ref={setNodeRef}
      data-task-id={stage.id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'border-b border-border bg-background',
        isDragging && 'relative z-10 border-y border-input'
      )}
    >
      <div
        className="flex min-h-row items-center gap-2 py-1 max-sm:flex-wrap"
        onKeyDown={(event) => {
          if (!event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
          event.preventDefault()
          onMove(event.key === 'ArrowUp' ? 'up' : 'down')
        }}
      >
        <button
          type="button"
          ref={setActivatorNodeRef}
          data-focus-slot="handle"
          aria-label={`Mover «${stage.title}»`}
          className="inline-flex size-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-[var(--radius)] text-muted-foreground hover:bg-surface"
          {...attributes}
          {...listeners}
        >
          <GripVerticalIcon className="size-4" aria-hidden />
        </button>

        <Button
          variant="ghost"
          size="icon"
          data-focus-slot="toggle"
          aria-expanded={expanded}
          aria-controls={`${id}-subtasks`}
          aria-label={`Subtareas de «${stage.title}»`}
          onClick={() => setExpanded((current) => !current)}
        >
          <ChevronRightIcon aria-hidden className={cn(expanded && 'rotate-90')} />
        </Button>

        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 max-sm:basis-[calc(100%-6rem)]">
          <InlineEditableText
            value={stage.title}
            label="Estadio"
            maxLength={500}
            className="font-semibold"
            data-focus-slot="title"
            onSave={(title) => update.mutate({ taskId: stage.id, changes: { title } })}
          />
          <span className="shrink-0 rounded-[4px] border border-input px-2 text-secondary">
            Estadio
          </span>
          {isEmpty ? (
            <span className="shrink-0 text-secondary font-medium text-warning">Sin subtareas</span>
          ) : (
            <span className="shrink-0 text-secondary text-muted-foreground tabular-nums">
              {done.length} de {stage.subtasks.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 max-sm:w-full max-sm:justify-end">
          {pendingMinutes > 0 && (
            <span className="shrink-0 text-secondary text-muted-foreground tabular-nums">
              Quedan {formatDuration(pendingMinutes)}
            </span>
          )}

          {isEmpty && (
            <Button
              variant="ghost"
              size="icon"
              data-focus-slot="convert"
              aria-label={`Convertir «${stage.title}» en paso`}
              title="Convertir en paso"
              onClick={onConvert}
            >
              <ListIcon aria-hidden />
            </Button>
          )}

          <DeleteStageButton stage={stage} onDeleting={onDeleting} />
        </div>
      </div>

      {expanded && (
        <div id={`${id}-subtasks`} className="grid gap-2 pb-3 pl-10 max-sm:pl-3">
          {pending.length > 0 && (
            <TaskList
              projectId={projectId}
              parentId={stage.id}
              label={`Subtareas pendientes de «${stage.title}»`}
              tasks={pending.map((task) => ({ ...task, subtasks: [] }))}
              nextActionId={nextActionId}
              onEmptied={() => addSubtaskRef.current?.focus()}
            />
          )}
          <AddSubtaskField ref={addSubtaskRef} projectId={projectId} stage={stage} />
          <DoneTasks tasks={done.map((task) => ({ ...task, subtasks: [] }))} nested />
        </div>
      )}
    </li>
  )
}
