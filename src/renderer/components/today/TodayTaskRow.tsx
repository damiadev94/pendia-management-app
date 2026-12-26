import type { ReactNode } from 'react'
import { formatShortDay } from '@shared/dates'
import { formatDuration } from '@shared/format'
import type { TodayTask } from '@shared/types'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { PROJECT_TYPE_SWATCH } from '@renderer/lib/labels'
import { cn } from '@renderer/lib/utils'
import { useWrite } from '@renderer/queries/projects'

interface TodayTaskRowProps {
  task: TodayTask
  /** Larger text for "Las tres". */
  prominent?: boolean
  /** Show the day it was planned for (in "Quedó de antes"). */
  showPlannedDay?: boolean
  /** No checkbox: leftover tasks are decided first (R8). */
  completable?: boolean
  actions: ReactNode
}

export function TodayTaskRow({
  task,
  prominent = false,
  showPlannedDay = false,
  completable = true,
  actions
}: TodayTaskRowProps): React.JSX.Element {
  const complete = useWrite('tasks:complete')
  const reopen = useWrite('tasks:reopen')
  const done = task.doneAt !== null

  return (
    <li
      data-task-id={task.id}
      className="flex min-h-row flex-wrap items-center gap-x-3 gap-y-1 border-b border-border py-2"
    >
      {completable && (
        <Checkbox
          data-focus-slot="checkbox"
          checked={done}
          onCheckedChange={() =>
            done ? reopen.mutate({ taskId: task.id }) : complete.mutate({ taskId: task.id })
          }
          aria-label={done ? `Reabrir «${task.title}»` : `Completar «${task.title}»`}
        />
      )}
      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'break-words',
            prominent && 'text-top-task font-medium',
            done && 'text-done line-through'
          )}
        >
          {task.title}
        </p>
        <p className="flex flex-wrap items-center gap-x-3 text-secondary text-muted-foreground">
          {task.project && (
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn(
                  'size-2 rounded-[var(--radius-swatch)]',
                  PROJECT_TYPE_SWATCH[task.project.type]
                )}
              />
              {task.project.name}
              {task.stage && ` › ${task.stage.title}`}
            </span>
          )}
          {task.estimatedMinutes !== null && <span>{formatDuration(task.estimatedMinutes)}</span>}
          {showPlannedDay && task.plannedFor && (
            <span>Era para el {formatShortDay(task.plannedFor)}</span>
          )}
        </p>
      </div>
      {/* Quieter than the task: they are needed now and then, the task always. */}
      <div className="flex flex-wrap items-center gap-1 [&_button]:px-3 [&_button]:text-secondary [&_button]:text-muted-foreground [&_button]:hover:text-foreground">
        {actions}
      </div>
    </li>
  )
}
