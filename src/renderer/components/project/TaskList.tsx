import { useEffect, useRef, useState } from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type ScreenReaderInstructions
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy
} from '@dnd-kit/sortable'
import type { MoveDirection } from '@shared/schemas'
import type { ProjectItem, TaskRecord } from '@shared/types'
import { useWrite } from '@renderer/queries/projects'
import { StageRow } from './StageRow'
import { TaskRow } from './TaskRow'

const INSTRUCTIONS: ScreenReaderInstructions = {
  draggable:
    'Para mover la tarea, apretá Espacio, usá las flechas y apretá Espacio otra vez para soltarla. Esc cancela. También podés usar Alt más flecha arriba o abajo.'
}

function titleOf(tasks: TaskRecord[], id: string | number): string {
  return tasks.find((task) => task.id === Number(id))?.title ?? 'la tarea'
}

function positionOf(tasks: TaskRecord[], id: string | number | undefined): number {
  return tasks.findIndex((task) => task.id === Number(id)) + 1
}

interface TaskListProps {
  projectId: number
  /** The estadio whose subtasks these are; null for the project's own list. */
  parentId: number | null
  /** Accessible name of the list. */
  label: string
  tasks: ProjectItem[]
  nextActionId: number | null
  /** Called when the last pending task leaves the list, to move focus somewhere useful. */
  onEmptied: () => void
}

// The element that takes focus in each kind of row: an estadio has no checkbox.
const MAIN_SLOT = { paso: 'checkbox', estadio: 'toggle' } as const

type FocusTarget = { taskId: number; slot: string }

/**
 * Pending tasks in order. Drag by the handle or Alt+↑/↓ to reorder. Used for the project's
 * list and, inside each estadio, for its subtasks: an item never leaves its list.
 */
export function TaskList({
  projectId,
  parentId,
  label,
  tasks,
  nextActionId,
  onEmptied
}: TaskListProps): React.JSX.Element {
  const reorder = useWrite('tasks:reorder')
  const move = useWrite('tasks:move')
  const complete = useWrite('tasks:complete')
  const remove = useWrite('tasks:delete')
  const setKind = useWrite('tasks:setKind')
  // Optimistic order while a drag is being saved.
  const [optimisticOrder, setOptimisticOrder] = useState<number[] | null>(null)
  const savedOrder = tasks.map((task) => task.id).join()
  const [lastSavedOrder, setLastSavedOrder] = useState(savedOrder)
  // The list arrived again with its new order: from here on it shows what is saved.
  if (savedOrder !== lastSavedOrder) {
    setLastSavedOrder(savedOrder)
    setOptimisticOrder(null)
  }
  const pendingFocus = useRef<FocusTarget | null>(null)

  const ordered = optimisticOrder
    ? optimisticOrder.flatMap((id) => tasks.find((task) => task.id === id) ?? [])
    : tasks

  // Moving or removing a row can drop focus; put it back where the person expects it.
  useEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    const element = document.querySelector<HTMLElement>(
      `[data-task-id="${target.taskId}"] [data-focus-slot="${target.slot}"]`
    )
    if (element) {
      element.focus()
      pendingFocus.current = null
    }
  }, [tasks])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  )

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Moviendo «${titleOf(tasks, active.id)}».`,
    onDragOver: ({ active, over }) =>
      over
        ? `«${titleOf(tasks, active.id)}» va al lugar ${positionOf(ordered, over.id)}.`
        : undefined,
    onDragEnd: ({ active, over }) =>
      over
        ? `«${titleOf(tasks, active.id)}» quedó en el lugar ${positionOf(ordered, over.id)}.`
        : `«${titleOf(tasks, active.id)}» volvió a su lugar.`,
    onDragCancel: ({ active }) => `Se canceló. «${titleOf(tasks, active.id)}» volvió a su lugar.`
  }

  function handleDragEnd({ active, over }: DragEndEvent): void {
    if (!over || active.id === over.id) return
    const ids = ordered.map((task) => task.id)
    const newOrder = arrayMove(ids, ids.indexOf(Number(active.id)), ids.indexOf(Number(over.id)))
    setOptimisticOrder(newOrder)
    reorder.mutate(
      { projectId, parentId, orderedTaskIds: newOrder },
      { onError: () => setOptimisticOrder(null) }
    )
  }

  function rememberFocus(taskId: number): void {
    const slot = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>(
      '[data-focus-slot]'
    )?.dataset['focusSlot']
    const kind = tasks.find((task) => task.id === taskId)?.kind ?? 'paso'
    pendingFocus.current = { taskId, slot: slot ?? MAIN_SLOT[kind] }
  }

  function handleMove(taskId: number, direction: MoveDirection): void {
    rememberFocus(taskId)
    move.mutate({ taskId, direction })
  }

  // The row is replaced by the other kind's row: keep focus on its convert button.
  function handleConvert(task: ProjectItem): void {
    rememberFocus(task.id)
    setKind.mutate({ taskId: task.id, kind: task.kind === 'paso' ? 'estadio' : 'paso' })
  }

  // After completing or deleting, focus the next task's checkbox (or the add field).
  function focusAfterLeaving(taskId: number): void {
    const index = ordered.findIndex((task) => task.id === taskId)
    const neighbour = ordered[index + 1] ?? ordered[index - 1]
    if (neighbour) {
      pendingFocus.current = { taskId: neighbour.id, slot: MAIN_SLOT[neighbour.kind] }
    } else {
      onEmptied()
    }
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      accessibility={{ screenReaderInstructions: INSTRUCTIONS, announcements }}
    >
      <SortableContext
        items={ordered.map((task) => task.id)}
        strategy={verticalListSortingStrategy}
      >
        <ul
          aria-label={label}
          className={parentId === null ? 'mt-4 border-t border-border' : 'border-t border-border'}
        >
          {ordered.map((task) =>
            task.kind === 'estadio' ? (
              <StageRow
                key={task.id}
                projectId={projectId}
                stage={task}
                nextActionId={nextActionId}
                onMove={(direction) => handleMove(task.id, direction)}
                onConvert={() => handleConvert(task)}
                onDeleting={() => focusAfterLeaving(task.id)}
              />
            ) : (
              <TaskRow
                key={task.id}
                task={task}
                isNextAction={task.id === nextActionId}
                onConvert={parentId === null ? () => handleConvert(task) : undefined}
                onMove={(direction) => handleMove(task.id, direction)}
                onComplete={(onFailed) => {
                  focusAfterLeaving(task.id)
                  complete.mutate({ taskId: task.id }, { onError: onFailed })
                }}
                onDelete={() => {
                  focusAfterLeaving(task.id)
                  remove.mutate({ taskId: task.id })
                }}
              />
            )
          )}
        </ul>
      </SortableContext>
    </DndContext>
  )
}
