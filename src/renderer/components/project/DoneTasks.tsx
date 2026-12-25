import { useState } from 'react'
import { ChevronRightIcon, Trash2Icon } from 'lucide-react'
import type { TaskRecord } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Checkbox } from '@renderer/components/ui/checkbox'
import { cn } from '@renderer/lib/utils'
import { useWrite } from '@renderer/queries/projects'

/** Done tasks at the end, folded: "2 terminadas". Unchecking reopens. */
export function DoneTasks({ tasks }: { tasks: TaskRecord[] }): React.JSX.Element | null {
  const [expanded, setExpanded] = useState(false)
  const reopen = useWrite('tasks:reopen')
  const remove = useWrite('tasks:delete')

  if (tasks.length === 0) return null

  return (
    <div className="mt-6">
      <Button
        variant="ghost"
        className="-ml-3"
        aria-expanded={expanded}
        aria-controls="done-tasks"
        onClick={() => setExpanded((current) => !current)}
      >
        <ChevronRightIcon aria-hidden className={cn(expanded && 'rotate-90')} />
        {tasks.length === 1 ? '1 terminada' : `${tasks.length} terminadas`}
      </Button>
      {expanded && (
        <ul id="done-tasks" aria-label="Tareas terminadas" className="mt-2 border-t border-border">
          {tasks.map((task) => (
            <li
              key={task.id}
              className="flex min-h-row items-center gap-2 border-b border-border py-1 pl-10"
            >
              <Checkbox
                checked
                onCheckedChange={() => reopen.mutate({ taskId: task.id })}
                aria-label={`Reabrir «${task.title}»`}
              />
              <span className="min-w-0 flex-1 px-2 break-words text-done line-through">
                {task.title}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Borrar «${task.title}»`}
                onClick={() => remove.mutate({ taskId: task.id })}
              >
                <Trash2Icon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
