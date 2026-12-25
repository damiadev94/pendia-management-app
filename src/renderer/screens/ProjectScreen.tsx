import { useRef } from 'react'
import { AddTaskField } from '@renderer/components/project/AddTaskField'
import { DoneTasks } from '@renderer/components/project/DoneTasks'
import { ProjectHeader } from '@renderer/components/project/ProjectHeader'
import { ProjectNotes } from '@renderer/components/project/ProjectNotes'
import { TaskList } from '@renderer/components/project/TaskList'
import type { Navigate } from '@renderer/navigation'
import { useProjectDetail } from '@renderer/queries/projects'

interface ProjectScreenProps {
  projectId: number
  /** Open with the cursor in "Agregar tarea" (new project, "Agregar" in the list). */
  focusAddTask: boolean
  onNavigate: Navigate
}

export function ProjectScreen({
  projectId,
  focusAddTask,
  onNavigate
}: ProjectScreenProps): React.JSX.Element | null {
  const { data, isError } = useProjectDetail(projectId)
  const addTaskRef = useRef<HTMLInputElement>(null)
  const goBack = (): void => onNavigate({ screen: 'proyectos', focusProjectId: projectId })

  if (isError) {
    // The global notice explains what happened; offer the way out.
    return (
      <button
        type="button"
        className="underline underline-offset-4"
        onClick={() => onNavigate({ screen: 'proyectos' })}
      >
        Volver a Proyectos
      </button>
    )
  }
  if (!data) return null

  const { project, pendingTasks, doneTasks, nextActionId } = data
  const hasNoTasks = pendingTasks.length === 0 && doneTasks.length === 0

  return (
    <div className="@container">
      <ProjectHeader
        project={project}
        focusTitle={!focusAddTask && !hasNoTasks}
        onBack={goBack}
        onDeleted={() => onNavigate({ screen: 'proyectos' })}
      />

      <div className="mt-8 grid items-start gap-8 @3xl:grid-cols-[minmax(0,1fr)_18rem]">
        <section aria-labelledby="tasks-title" className="min-w-0">
          <h2 id="tasks-title" className="sr-only">
            Tareas
          </h2>
          <AddTaskField
            ref={addTaskRef}
            projectId={project.id}
            autoFocus={focusAddTask || hasNoTasks}
          />
          {pendingTasks.length === 0 ? (
            <p className="mt-6 text-section">
              {hasNoTasks ? '¿Cuál es el primer paso?' : 'No quedan tareas pendientes.'}
            </p>
          ) : (
            <TaskList
              projectId={project.id}
              tasks={pendingTasks}
              nextActionId={nextActionId}
              onEmptied={() => addTaskRef.current?.focus()}
            />
          )}
          <DoneTasks tasks={doneTasks} />
        </section>

        <ProjectNotes projectId={project.id} notes={project.notes} />
      </div>
    </div>
  )
}
