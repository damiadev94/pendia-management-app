import { useId, useState } from 'react'
import { ChevronRightIcon, Trash2Icon } from 'lucide-react'
import { plural } from '@shared/format'
import type { ProjectItem, TaskRecord } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { cn } from '@renderer/lib/utils'
import { useWrite } from '@renderer/queries/projects'
import { DeleteStageButton } from './DeleteStageButton'

interface DoneTasksProps {
  tasks: ProjectItem[]
  /** Inside an estadio: no top margin, its own label. */
  nested?: boolean
}

/**
 * Done tasks at the end, folded: "2 terminadas". Unchecking reopens. A done estadio has no
 * checkbox: it comes back by reopening one of its subtasks (R10).
 */
export function DoneTasks({ tasks, nested = false }: DoneTasksProps): React.JSX.Element | null {
  const [expanded, setExpanded] = useState(false)
  const id = useId()

  if (tasks.length === 0) return null

  return (
    <div className={cn(!nested && 'mt-6')}>
      <Button
        variant="ghost"
        className="-ml-3"
        aria-expanded={expanded}
        aria-controls={id}
        onClick={() => setExpanded((current) => !current)}
      >
        <ChevronRightIcon aria-hidden className={cn(expanded && 'rotate-90')} />
        {tasks.length === 1 ? '1 terminada' : `${tasks.length} terminadas`}
      </Button>
      {expanded && (
        <ul
          id={id}
          aria-label={nested ? 'Subtareas terminadas' : 'Tareas terminadas'}
          className="mt-2 border-t border-border"
        >
          {tasks.map((task) =>
            task.kind === 'estadio' ? (
              <DoneStage key={task.id} stage={task} />
            ) : (
              <DoneTask key={task.id} task={task} />
            )
          )}
        </ul>
      )}
    </div>
  )
}

function DoneTask({ task }: { task: TaskRecord }): React.JSX.Element {
  const reopen = useWrite('tasks:reopen')
  const remove = useWrite('tasks:delete')
  return (
    <li className="flex min-h-row items-center gap-2 border-b border-border py-1 pl-10">
      <Checkbox
        checked
        onCheckedChange={() => reopen.mutate({ taskId: task.id })}
        aria-label={`Reabrir «${task.title}»`}
      />
      <span className="min-w-0 flex-1 px-2 break-words text-done line-through">{task.title}</span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Borrar «${task.title}»`}
        onClick={() => remove.mutate({ taskId: task.id })}
      >
        <Trash2Icon aria-hidden />
      </Button>
    </li>
  )
}

function DoneStage({ stage }: { stage: ProjectItem }): React.JSX.Element {
  return (
    <li className="border-b border-border">
      <div className="flex min-h-row items-center gap-2 py-1 pl-10">
        <span className="min-w-0 flex-1 px-2 break-words">
          <span className="font-semibold text-done line-through">{stage.title}</span>{' '}
          <span className="text-secondary text-muted-foreground">
            Estadio, {plural(stage.subtasks.length, 'subtarea', 'subtareas')}
          </span>
        </span>
        <DeleteStageButton stage={stage} />
      </div>
      <ul aria-label={`Subtareas de «${stage.title}»`} className="pb-2 pl-10">
        {stage.subtasks.map((task) => (
          <DoneTask key={task.id} task={task} />
        ))}
      </ul>
    </li>
  )
}
