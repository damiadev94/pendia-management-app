import { useRef, useState } from 'react'
import { ArrowLeftIcon } from 'lucide-react'
import { describeDueDate } from '@shared/dates'
import type { ProjectRecord } from '@shared/types'
import { InlineEditableText } from '@renderer/components/InlineEditableText'
import { TypeLabel } from '@renderer/components/TypeLabel'
import { Button } from '@renderer/components/ui/button'
import { fieldClassName } from '@renderer/components/ui/input'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { PROJECT_STATUS_LABEL } from '@renderer/lib/labels'
import { useToday } from '@renderer/lib/today'
import { useFocusOnMount } from '@renderer/lib/use-focus-on-mount'
import { useWrite } from '@renderer/queries/projects'
import { cn } from '@renderer/lib/utils'
import { DeleteProjectDialog } from './DeleteProjectDialog'

interface ProjectHeaderProps {
  project: ProjectRecord
  focusTitle: boolean
  onBack: () => void
  onDeleted: () => void
  /** Opens "Copiar estadios de…"; focus goes back to the given element afterwards. */
  onCopyStages: (returnFocusTo: HTMLElement | null) => void
}

/** Back, name editable in place, type, date and the menu with Pausar, Terminar and Borrar. */
export function ProjectHeader({
  project,
  focusTitle,
  onBack,
  onDeleted,
  onCopyStages
}: ProjectHeaderProps): React.JSX.Element {
  const today = useToday()
  const update = useWrite('projects:update')
  const setStatus = useWrite('projects:setStatus')
  const setOngoing = useWrite('projects:setOngoing')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const menuTriggerRef = useRef<HTMLButtonElement>(null)
  const nameRef = useRef<HTMLHeadingElement>(null)
  useFocusOnMount(nameRef, focusTitle)

  const due = project.dueDate ? describeDueDate(project.dueDate, today) : null
  const changeStatus = (status: ProjectRecord['status']): void =>
    setStatus.mutate({ projectId: project.id, status })

  return (
    <header className="flex flex-col gap-4">
      <div>
        <Button variant="ghost" className="-ml-3" onClick={onBack}>
          <ArrowLeftIcon aria-hidden />
          Volver
        </Button>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <h1 ref={nameRef} tabIndex={-1} className="min-w-0 flex-1 text-screen-title font-semibold">
          <InlineEditableText
            value={project.name}
            label="Nombre del proyecto"
            maxLength={200}
            className="-ml-2 py-1"
            onSave={(name) => update.mutate({ projectId: project.id, changes: { name } })}
          />
        </h1>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button ref={menuTriggerRef}>Opciones</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {project.status === 'activo' && (
              <DropdownMenuItem onSelect={() => changeStatus('pausado')}>Pausar</DropdownMenuItem>
            )}
            {project.status !== 'activo' && (
              <DropdownMenuItem onSelect={() => changeStatus('activo')}>
                {project.status === 'terminado' ? 'Reabrir' : 'Reanudar'}
              </DropdownMenuItem>
            )}
            {project.status !== 'terminado' && (
              <DropdownMenuItem onSelect={() => changeStatus('terminado')}>
                Terminar
              </DropdownMenuItem>
            )}
<<<<<<< HEAD
            <DropdownMenuItem onSelect={() => onCopyStages(menuTriggerRef.current)}>
              Copiar estadios de…
=======
            <DropdownMenuItem
              onSelect={() =>
                setOngoing.mutate({ projectId: project.id, ongoing: !project.ongoing })
              }
            >
              {project.ongoing ? 'Pasar a proyecto con final' : 'Pasar a proyecto continuo'}
>>>>>>> 55ccdc4024f719e0494596ec75a76d83788e5dca
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={() => setDeleteOpen(true)}>
              Borrar proyecto
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <dl className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <div className="flex items-center gap-2">
          <dt className="text-muted-foreground">Tipo</dt>
          <dd>
            <TypeLabel type={project.type} />
          </dd>
        </div>
        {project.status !== 'activo' && (
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">Estado</dt>
            <dd className="font-medium">{PROJECT_STATUS_LABEL[project.status]}</dd>
          </div>
        )}
        {project.ongoing ? (
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">Duración</dt>
            <dd>Continuo</dd>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <dt>
              <label htmlFor="project-due-date" className="text-muted-foreground">
                Fecha
              </label>
            </dt>
            <dd className="flex items-center gap-3">
              <input
                id="project-due-date"
                type="date"
                value={project.dueDate ?? ''}
                onChange={(event) =>
                  update.mutate({
                    projectId: project.id,
                    changes: { dueDate: event.target.value === '' ? null : event.target.value }
                  })
                }
                className={cn(fieldClassName, 'h-control w-auto')}
              />
              {due?.overdue && <span className="font-medium text-warning">{due.text}</span>}
            </dd>
          </div>
        )}
        {project.purpose && (
          <div className="flex items-center gap-2">
            <dt className="text-muted-foreground">Para qué</dt>
            <dd>{project.purpose}</dd>
          </div>
        )}
      </dl>

      <DeleteProjectDialog
        project={project}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        returnFocusTo={menuTriggerRef}
        onDeleted={onDeleted}
      />
    </header>
  )
}
