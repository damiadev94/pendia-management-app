import { describeDueDate } from '@shared/dates'
import type { TodayView } from '@shared/types'
import type { Navigate } from '@renderer/navigation'

interface TodaySidebarProps {
  view: TodayView
  onNavigate: Navigate
}

/** Stage 1 right column: "Vence pronto" and projects without a next action. Empty sections hide. */
export function TodaySidebar({ view, onNavigate }: TodaySidebarProps): React.JSX.Element | null {
  const { dueSoon, missingNextAction, day } = view
  if (dueSoon.length === 0 && missingNextAction.length === 0) return null

  // Real links: blue and underlined (DESIGN.md §3.6).
  const linkClass = 'rounded-[2px] text-left text-ring underline underline-offset-4 break-words'

  return (
    <aside aria-label="Para tener en cuenta" className="grid gap-[var(--stack-gap)]">
      {dueSoon.length > 0 && (
        <section aria-labelledby="due-soon-title" className="card">
          <h2 id="due-soon-title" className="card-title mb-3">
            Vence pronto
          </h2>
          <ul className="grid gap-3">
            {dueSoon.map((item) => {
              const due = describeDueDate(item.dueDate, day)
              return (
                <li key={`${item.kind}-${item.id}`} className="grid">
                  {item.projectId !== null ? (
                    <a
                      href={`#proyecto-${item.projectId}`}
                      className={linkClass}
                      onClick={(event) => {
                        event.preventDefault()
                        onNavigate({ screen: 'proyecto', projectId: item.projectId as number })
                      }}
                    >
                      {item.title}
                    </a>
                  ) : (
                    <span className="break-words">{item.title}</span>
                  )}
                  <span
                    className={
                      due.overdue
                        ? 'text-secondary font-medium text-warning'
                        : 'text-secondary text-muted-foreground'
                    }
                  >
                    {item.kind === 'project' ? `Proyecto. ${due.text}` : due.text}
                  </span>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {missingNextAction.length > 0 && (
        <section aria-labelledby="missing-next-title" className="card">
          <h2 id="missing-next-title" className="card-title mb-3">
            Sin próxima acción
          </h2>
          <ul className="grid gap-2">
            {missingNextAction.map((project) => (
              <li key={project.id}>
                <a
                  href={`#proyecto-${project.id}`}
                  className={linkClass}
                  onClick={(event) => {
                    event.preventDefault()
                    onNavigate({ screen: 'proyecto', projectId: project.id, focusAddTask: true })
                  }}
                >
                  {project.name}
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  )
}
