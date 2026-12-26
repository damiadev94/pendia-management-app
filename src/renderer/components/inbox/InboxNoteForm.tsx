import { useEffect, useId, useRef, useState } from 'react'
import { formatShortDay, toLocalDay } from '@shared/dates'
import type { InboxRecord, ProjectSummary } from '@shared/types'
import { Button } from '@renderer/components/ui/button'
import { Input, fieldClassName } from '@renderer/components/ui/input'
import { understandCapture } from '@renderer/lib/capture'
import { cn } from '@renderer/lib/utils'
import { useProjectStages, useWrite } from '@renderer/queries/projects'

interface InboxNoteFormProps {
  note: InboxRecord
  projects: ProjectSummary[]
  /** True when this is the only note left: "Dejar para después" then closes the panel. */
  isLast: boolean
  onSkip: () => void
}

const MAX_MINUTES = 1440

/**
 * One note: the original text and what the app understood, in editable fields.
 * Enter creates the task and the next note appears.
 */
export function InboxNoteForm({
  note,
  projects,
  isLast,
  onSkip
}: InboxNoteFormProps): React.JSX.Element {
  // Relative words ("mañana") mean relative to the day it was written.
  const writtenOn = toLocalDay(note.createdAt)
  const [suggested] = useState(() => understandCapture(note.rawText, writtenOn, projects))
  const [title, setTitle] = useState(suggested.title)
  const [projectId, setProjectId] = useState(suggested.project ? String(suggested.project.id) : '')
  // Optional: the estadio the task goes into, within the chosen project.
  const [stageId, setStageId] = useState('')
  const stages = useProjectStages(projectId === '' ? null : Number(projectId))
  const [plannedFor, setPlannedFor] = useState(suggested.plannedFor ?? '')
  const [minutes, setMinutes] = useState(suggested.estimatedMinutes?.toString() ?? '')
  const [problem, setProblem] = useState<{ field: 'title' | 'minutes'; message: string } | null>(
    null
  )

  const toTask = useWrite('inbox:toTask', { inlineError: true })
  const remove = useWrite('inbox:delete', { inlineError: true })
  const titleRef = useRef<HTMLInputElement>(null)
  const id = useId()

  useEffect(() => {
    titleRef.current?.focus()
    titleRef.current?.select()
  }, [])

  function submit(event: React.FormEvent): void {
    event.preventDefault()
    const trimmed = title.trim()
    if (trimmed === '') {
      setProblem({ field: 'title', message: 'Escribí la tarea.' })
      titleRef.current?.focus()
      return
    }
    let estimatedMinutes: number | null = null
    if (minutes.trim() !== '') {
      const value = Number(minutes.trim())
      if (!Number.isInteger(value) || value <= 0 || value > MAX_MINUTES) {
        setProblem({
          field: 'minutes',
          message: 'La duración va en minutos enteros, entre 1 y 1440.'
        })
        return
      }
      estimatedMinutes = value
    }
    setProblem(null)
    toTask.mutate({
      inboxId: note.id,
      task: {
        title: trimmed,
        projectId: projectId === '' ? null : Number(projectId),
        parentId: stageId === '' ? null : Number(stageId),
        plannedFor: plannedFor === '' ? null : plannedFor,
        estimatedMinutes
      }
    })
  }

  const serverError = toTask.error?.message ?? remove.error?.message ?? null
  const busy = toTask.isPending || remove.isPending

  return (
    <form onSubmit={submit} className="grid gap-5" aria-describedby={`${id}-original`}>
      <figure className="grid gap-1 rounded-[var(--radius)] bg-surface p-3">
        <figcaption className="text-secondary text-muted-foreground">
          Anotado el {formatShortDay(writtenOn)}
        </figcaption>
        <blockquote id={`${id}-original`} className="break-words whitespace-pre-wrap">
          {note.rawText}
        </blockquote>
      </figure>

      {suggested.isMoney && (
        <p className="border-l-4 border-warning pl-3">
          <strong className="font-semibold">Parece un movimiento de plata.</strong> Plata llega más
          adelante: dejalo para después, o crealo como tarea si es algo para hacer.
        </p>
      )}

      <div className="grid gap-2">
        <label htmlFor={`${id}-title`} className="font-medium">
          Tarea
        </label>
        <Input
          ref={titleRef}
          id={`${id}-title`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          aria-invalid={problem?.field === 'title' || undefined}
          aria-describedby={problem?.field === 'title' ? `${id}-problem` : undefined}
        />
      </div>

      <div className="grid gap-2">
        <label htmlFor={`${id}-project`} className="font-medium">
          Proyecto
        </label>
        <select
          id={`${id}-project`}
          value={projectId}
          onChange={(event) => {
            setProjectId(event.target.value)
            setStageId('')
          }}
          className={cn(fieldClassName, 'h-control')}
        >
          <option value="">Sin proyecto</option>
          {projects.map((project) => (
            <option key={project.id} value={project.id}>
              {project.name}
            </option>
          ))}
        </select>
        {suggested.unknownProject && (
          <p className="text-secondary text-muted-foreground">
            Ningún proyecto activo con «{suggested.unknownProject}».
          </p>
        )}
      </div>

      {stages.length > 0 && (
        <div className="grid gap-2">
          <label htmlFor={`${id}-stage`} className="font-medium">
            Estadio <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <select
            id={`${id}-stage`}
            value={stageId}
            onChange={(event) => setStageId(event.target.value)}
            className={cn(fieldClassName, 'h-control')}
          >
            <option value="">Ninguno: paso del proyecto</option>
            {stages.map((stage) => (
              <option key={stage.id} value={stage.id}>
                {stage.title}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-wrap gap-4">
        <div className="grid gap-2">
          <label htmlFor={`${id}-day`} className="font-medium">
            Día <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <Input
            id={`${id}-day`}
            type="date"
            value={plannedFor}
            onChange={(event) => setPlannedFor(event.target.value)}
            className="w-auto"
          />
        </div>
        <div className="grid gap-2">
          <label htmlFor={`${id}-minutes`} className="font-medium">
            Duración en minutos{' '}
            <span className="font-normal text-muted-foreground">(opcional)</span>
          </label>
          <Input
            id={`${id}-minutes`}
            inputMode="numeric"
            value={minutes}
            onChange={(event) => setMinutes(event.target.value)}
            aria-invalid={problem?.field === 'minutes' || undefined}
            aria-describedby={problem?.field === 'minutes' ? `${id}-problem` : undefined}
            className="w-32"
          />
        </div>
      </div>

      {(problem || serverError) && (
        <p id={`${id}-problem`} role="alert" className="text-destructive">
          {problem?.message ?? serverError}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="primary" disabled={busy}>
          Crear tarea
        </Button>
        <Button onClick={onSkip} disabled={busy}>
          {isLast ? 'Dejar para después y cerrar' : 'Dejar para después'}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={() => remove.mutate({ inboxId: note.id })}>
          Borrar
        </Button>
      </div>
    </form>
  )
}
