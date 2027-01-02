import { useEffect, useRef, useState } from 'react'
import { PROJECT_STATUS, PROJECT_TYPES, type ProjectStatus } from '@shared/domain'
import { EmptyState } from '@renderer/components/EmptyState'
import { Loading } from '@renderer/components/Loading'
import { NewProjectDialog } from '@renderer/components/projects/NewProjectDialog'
import { ProjectsTable } from '@renderer/components/projects/ProjectsTable'
import { TypeLabel } from '@renderer/components/TypeLabel'
import { Button } from '@renderer/components/ui/button'
import { SegmentedRadio } from '@renderer/components/ui/radio-group'
import { PROJECT_STATUS_FILTER_LABEL } from '@renderer/lib/labels'
import { useFocusOnMount } from '@renderer/lib/use-focus-on-mount'
import type { Navigate } from '@renderer/navigation'
import { useProjectCounts, useProjects } from '@renderer/queries/projects'

const STATUS_OPTIONS = PROJECT_STATUS.map((status) => ({
  value: status,
  label: PROJECT_STATUS_FILTER_LABEL[status]
}))

const EMPTY_FILTER_MESSAGE: Record<ProjectStatus, string> = {
  activo: 'No hay proyectos activos.',
  pausado: 'No hay proyectos pausados.',
  terminado: 'Todavía no terminaste ningún proyecto.'
}

interface ProyectosScreenProps {
  /** Project to focus when coming back from its detail. */
  focusProjectId?: number
  onNavigate: Navigate
}

export function ProyectosScreen({
  focusProjectId,
  onNavigate
}: ProyectosScreenProps): React.JSX.Element {
  const [status, setStatus] = useState<ProjectStatus>('activo')
  const { data: counts, isError } = useProjectCounts()
  const { data: projects } = useProjects(status)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useFocusOnMount(titleRef, focusProjectId === undefined)

  // Coming back from a project: return focus to its row.
  useEffect(() => {
    if (focusProjectId === undefined || !projects) return
    document.querySelector<HTMLElement>(`[data-project-link="${focusProjectId}"]`)?.focus()
  }, [focusProjectId, projects])

  const openProject = (projectId: number, focusAddTask = false): void =>
    onNavigate({ screen: 'proyecto', projectId, focusAddTask })

  const isFirstUse = counts !== undefined && Object.values(counts).every((count) => count === 0)
  const newProjectButton = (
    <NewProjectDialog onCreated={(projectId) => openProject(projectId, true)}>
      <Button variant="primary">Nuevo proyecto</Button>
    </NewProjectDialog>
  )

  return (
    <section aria-labelledby="proyectos-title">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1
          id="proyectos-title"
          ref={titleRef}
          tabIndex={-1}
          className="text-screen-title font-semibold"
        >
          Proyectos
        </h1>
        {counts !== undefined && !isFirstUse && newProjectButton}
      </div>

      {/* Wait for the counts: drawing the wrong layout first would move focus away. */}
      {counts === undefined ? (
        !isError && <Loading />
      ) : isFirstUse ? (
        <EmptyState
          message="Empezá por un proyecto que tengas entre manos."
          action={newProjectButton}
        />
      ) : (
        <>
          <div className="mt-8">
            <SegmentedRadio
              name="project-status"
              legend="Mostrar"
              hideLegend
              options={STATUS_OPTIONS}
              value={status}
              onChange={setStatus}
            />
          </div>

          {projects && projects.length === 0 && (
            <p className="mt-8 text-muted-foreground">{EMPTY_FILTER_MESSAGE[status]}</p>
          )}

          {projects &&
            PROJECT_TYPES.map((type) => {
              const ofType = projects.filter((project) => project.type === type)
              if (ofType.length === 0) return null
              const headingId = `projects-${type}`
              return (
                <section
                  key={type}
                  aria-labelledby={headingId}
                  className="card mt-[var(--stack-gap)]"
                >
                  <h2 id={headingId} className="card-title mb-2">
                    <TypeLabel type={type} />
                  </h2>
                  <ProjectsTable
                    labelledBy={headingId}
                    projects={ofType}
                    onOpen={(projectId) => openProject(projectId)}
                    onAddTask={(projectId) => openProject(projectId, true)}
                  />
                </section>
              )
            })}
        </>
      )}
    </section>
  )
}
