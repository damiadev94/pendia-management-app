import { useId, useState } from 'react'
import { plural } from '@shared/format'
import type { SearchResults } from '@shared/types'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle
} from '@renderer/components/ui/dialog'
import { PROJECT_STATUS_LABEL, PROJECT_TYPE_LABEL, PROJECT_TYPE_SWATCH } from '@renderer/lib/labels'
import { cn } from '@renderer/lib/utils'
import type { Navigate, Route } from '@renderer/navigation'
import { useSearch } from '@renderer/queries/search'

interface SearchDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onNavigate: Navigate
}

interface Option {
  key: string
  title: string
  detail: string
  swatch: string | null
  done: boolean
  route: Route
}

function describeTask(task: SearchResults['tasks'][number]): string {
  const what =
    task.kind === 'estadio'
      ? task.done
        ? 'Estadio terminado'
        : 'Estadio'
      : task.done
        ? 'Tarea terminada'
        : 'Tarea'
  const where = task.project ? task.project.name : 'Sin proyecto'
  return `${what} · ${where}${task.stage ? ` › ${task.stage.title}` : ''}`
}

function toOptions(results: SearchResults | undefined): Option[] {
  if (!results) return []
  const projects = results.projects.map<Option>((project) => ({
    key: `p${project.id}`,
    title: project.name,
    detail: `Proyecto · ${PROJECT_TYPE_LABEL[project.type]}${project.status === 'activo' ? '' : ` · ${PROJECT_STATUS_LABEL[project.status]}`}`,
    swatch: PROJECT_TYPE_SWATCH[project.type],
    done: false,
    route: { screen: 'proyecto', projectId: project.id }
  }))
  const tasks = results.tasks.map<Option>((task) => ({
    key: `t${task.id}`,
    title: task.title,
    detail: describeTask(task),
    swatch: task.project ? PROJECT_TYPE_SWATCH[task.project.type] : null,
    done: task.done,
    // Loose tasks live in Hoy: there is no other screen for them.
    route: task.project
      ? { screen: 'proyecto', projectId: task.project.id, focusTaskId: task.id }
      : { screen: 'hoy' }
  }))
  return [...projects, ...tasks]
}

/** Ctrl+K: projects and tasks by name. Arrows move, Enter opens, Esc closes. */
export function SearchDialog({
  open,
  onOpenChange,
  onNavigate
}: SearchDialogProps): React.JSX.Element {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const { data } = useSearch(open ? query : '')
  const id = useId()
  const listId = `${id}-results`

  const options = query.trim() === '' ? [] : toOptions(data)
  const activeIndex = Math.min(active, options.length - 1)

  function choose(option: Option | undefined): void {
    if (!option) return
    onOpenChange(false)
    onNavigate(option.route)
  }

  let status = 'Escribí parte del nombre de un proyecto o de una tarea.'
  if (query.trim() !== '' && data) {
    status =
      options.length === 0
        ? 'No encontré nada con eso.'
        : plural(options.length, 'resultado', 'resultados')
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setQuery('')
          setActive(0)
        }
        onOpenChange(next)
      }}
    >
      <DialogContent className="top-[15%] translate-y-0 sm:max-w-xl">
        <div className="grid gap-4">
          <div className="grid gap-1 pr-8">
            <DialogTitle>Buscar</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Proyectos y tareas.
            </DialogDescription>
          </div>
          <input
            role="combobox"
            aria-label="Buscar proyectos y tareas"
            aria-expanded={options.length > 0}
            aria-controls={listId}
            aria-activedescendant={options.length > 0 ? `${listId}-${activeIndex}` : undefined}
            aria-autocomplete="list"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault()
                if (options.length === 0) return
                const step = event.key === 'ArrowDown' ? 1 : -1
                setActive((activeIndex + step + options.length) % options.length)
              } else if (event.key === 'Enter') {
                event.preventDefault()
                choose(options[activeIndex])
              }
            }}
            className="h-control w-full rounded-[var(--radius)] border border-input bg-background px-3"
          />
          <p role="status" className="text-secondary text-muted-foreground">
            {status}
          </p>
          <ul
            id={listId}
            role="listbox"
            aria-label="Resultados"
            className="-mx-2 max-h-[50vh] overflow-y-auto"
          >
            {options.map((option, index) => (
              <li
                key={option.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
                onMouseMove={() => setActive(index)}
                className={cn(
                  'grid cursor-default gap-0.5 rounded-[var(--radius)] px-2 py-2',
                  index === activeIndex && 'bg-surface'
                )}
              >
                <span className={cn('break-words', option.done && 'text-done line-through')}>
                  {option.title}
                </span>
                <span className="inline-flex items-center gap-1.5 text-secondary text-muted-foreground">
                  {option.swatch && (
                    <span aria-hidden className={cn('size-2 rounded-[2px]', option.swatch)} />
                  )}
                  {option.detail}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  )
}
