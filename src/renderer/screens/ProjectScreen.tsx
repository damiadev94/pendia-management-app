import { useEffect, useRef, useState } from 'react'
import { AddTaskField } from '@renderer/components/project/AddTaskField'
import { CopyStagesDialog } from '@renderer/components/project/CopyStagesDialog'
import { Button } from '@renderer/components/ui/button'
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
  /** Open with the focus on this task (from the search). */
  focusTaskId?: number
  onNavigate: Navigate
}

export function ProjectScreen({
  projectId,
  focusAddTask,
  focusTaskId,
  onNavigate
}: ProjectScreenProps): React.JSX.Element | null {
  const { data, isError } = useProjectDetail(projectId)
  const addTaskRef = useRef<HTMLInputElement>(null)
  const goBack = (): void => onNavigate({ screen: 'proyectos', focusProjectId: projectId })
  const loaded = data !== undefined
  const focusedTask = useRef(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const copyReturnFocus = useRef<HTMLElement | null>(null)
  const openCopyStages = (returnFocusTo: HTMLElement | null): void => {
    copyReturnFocus.current = returnFocusTo
    setCopyOpen(true)
  }

  useEffect(() => {
    if (!loaded || focusTaskId === undefined || focusedTask.current) return
    focusedTask.current = true
    const title = document.querySelector<HTMLElement>(
      `[data-task-id="${focusTaskId}"] [data-focus-slot="title"]`
    )
    // A done task sits folded at the end: then the project title keeps the focus.
    if (title) {
      title.focus()
      title.scrollIntoView({ block: 'center' })
    } else {
      document.querySelector<HTMLElement>('h1')?.focus()
    }
  }, [loaded, focusTaskId])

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
        focusTitle={!focusAddTask && !hasNoTasks && focusTaskId === undefined}
        onBack={goBack}
        onDeleted={() => onNavigate({ screen: 'proyectos' })}
        onCopyStages={openCopyStages}
      />
      <CopyStagesDialog
        projectId={project.id}
        open={copyOpen}
        onOpenChange={setCopyOpen}
        returnFocusTo={copyReturnFocus}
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
<<<<<<< HEAD
            <div className="mt-6 grid justify-items-start gap-3">
              <p className="text-section">
                {hasNoTasks ? '¿Cuál es el primer paso?' : 'No quedan tareas pendientes.'}
              </p>
              {hasNoTasks && (
                <Button
                  variant="ghost"
                  className="-ml-3"
                  onClick={(event) => openCopyStages(event.currentTarget)}
                >
                  Copiar estadios de otro proyecto
                </Button>
              )}
            </div>
=======
            <p className="mt-6 text-section">
              {hasNoTasks
                ? '¿Cuál es el primer paso?'
                : project.ongoing
                  ? 'Todo hecho. ¿Cuál es la próxima?'
                  : 'No quedan tareas pendientes.'}
            </p>
>>>>>>> 55ccdc4024f719e0494596ec75a76d83788e5dca
          ) : (
            <TaskList
              projectId={project.id}
              parentId={null}
              label="Tareas pendientes"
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
