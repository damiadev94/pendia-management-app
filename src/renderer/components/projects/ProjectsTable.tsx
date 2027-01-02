import { describeDueDate, formatShortDay } from '@shared/dates'
import { plural } from '@shared/format'
import type { ProjectSummary } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { useToday } from '@renderer/lib/today'

interface ProjectsTableProps {
  labelledBy: string
  projects: ProjectSummary[]
  onOpen: (projectId: number) => void
  onAddTask: (projectId: number) => void
}

/** A real <table>: Proyecto, Próxima acción, Fecha, Tareas. The whole row opens the project. */
export function ProjectsTable({
  labelledBy,
  projects,
  onOpen,
  onAddTask
}: ProjectsTableProps): React.JSX.Element {
  const today = useToday()

  return (
    <table aria-labelledby={labelledBy} className="w-full table-fixed border-collapse">
      <colgroup>
        <col className="sm:w-[34%]" />
        <col className="max-sm:hidden" />
        <col className="w-36 max-sm:hidden" />
        <col className="w-24 sm:w-28" />
      </colgroup>
      <thead>
        <tr className="border-b border-border text-left text-secondary text-muted-foreground">
          <th scope="col" className="py-2 pr-4 font-medium">
            Proyecto
          </th>
          <th scope="col" className="py-2 pr-4 font-medium max-sm:hidden">
            Próxima acción
          </th>
          <th scope="col" className="py-2 pr-4 font-medium max-sm:hidden">
            Fecha
          </th>
          <th scope="col" className="py-2 text-right font-medium">
            Tareas
          </th>
        </tr>
      </thead>
      <tbody>
        {projects.map((project) => {
          return (
            <tr
              key={project.id}
              onClick={() => onOpen(project.id)}
              className="h-row border-b border-border align-middle hover:bg-surface"
            >
              <td className="py-2 pr-4 break-words">
                <a
                  href={`/proyectos/${project.id}`}
                  data-project-link={project.id}
                  onClick={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    onOpen(project.id)
                  }}
                  className="rounded-[2px] font-medium underline-offset-4 hover:underline"
                >
                  {project.name}
                </a>
                {/* On a phone there is no room for these columns: they go under the name. */}
                <div className="text-secondary sm:hidden">
                  <NextActionCell project={project} onAddTask={onAddTask} />
                  <div>
                    <DueCell project={project} today={today} />
                  </div>
                </div>
              </td>
              <td className="py-2 pr-4 break-words max-sm:hidden">
                <NextActionCell project={project} onAddTask={onAddTask} />
              </td>
              <td className="py-2 pr-4 max-sm:hidden">
                <DueCell project={project} today={today} />
              </td>
              <td className="py-2 text-right tabular-nums">
                {project.totalTaskCount === 0 ? (
                  <span className="text-muted-foreground">Sin tareas</span>
                ) : project.ongoing ? (
                  // Without an end, "2 de 7" would suggest progress that does not exist.
                  plural(project.totalTaskCount - project.doneTaskCount, 'pendiente', 'pendientes')
                ) : (
                  `${project.doneTaskCount} de ${project.totalTaskCount}`
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function NextActionCell({
  project,
  onAddTask
}: {
  project: ProjectSummary
  onAddTask: (projectId: number) => void
}): React.JSX.Element {
  return (
    <>
      {project.nextAction ? (
        project.nextAction.title
      ) : project.missingNextAction ? (
        <span className="flex flex-wrap items-center gap-3">
          <span className="font-medium text-warning">Sin próxima acción</span>
          <Button
            aria-label={`Agregar tarea a ${project.name}`}
            onClick={(event) => {
              event.stopPropagation()
              onAddTask(project.id)
            }}
          >
            Agregar
          </Button>
        </span>
      ) : (
        <span className="text-muted-foreground">Sin tareas pendientes</span>
      )}
    </>
  )
}

function DueCell({
  project,
  today
}: {
  project: ProjectSummary
  today: string
}): React.JSX.Element {
  const due = project.dueDate ? describeDueDate(project.dueDate, today) : null
  return (
    <>
      {project.ongoing ? (
        'Continuo'
      ) : due ? (
        <span
          className={due.overdue ? 'font-medium text-warning' : undefined}
          title={project.dueDate ? formatShortDay(project.dueDate) : undefined}
        >
          {due.text}
        </span>
      ) : (
        <span className="text-muted-foreground">Sin fecha</span>
      )}
    </>
  )
}
