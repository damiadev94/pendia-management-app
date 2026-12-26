import { forwardRef, useState } from 'react'
import type { TaskKind } from '@shared/domain'
import { Input } from '@renderer/components/ui/input'
import { SegmentedRadio } from '@renderer/components/ui/radio-group'
import { useWrite } from '@renderer/queries/projects'

interface AddTaskFieldProps {
  projectId: number
  autoFocus: boolean
}

const KIND_OPTIONS = [
  { value: 'paso', label: 'Paso' },
  { value: 'estadio', label: 'Estadio' }
] as const satisfies ReadonlyArray<{ value: TaskKind; label: string }>

/**
 * Always visible at the top of the list. Enter adds and leaves the cursor ready for another.
 * The kind stays selected, so several estadios can be added in a row.
 */
export const AddTaskField = forwardRef<HTMLInputElement, AddTaskFieldProps>(function AddTaskField(
  { projectId, autoFocus },
  ref
) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState<TaskKind>('paso')
  const create = useWrite('tasks:create')

  return (
    <form
      className="flex flex-wrap items-center gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        const trimmed = title.trim()
        if (trimmed.length === 0) return
        // Clear at once so the next task can be typed while this one saves.
        setTitle('')
        create.mutate(
          { projectId, kind, title: trimmed },
          { onError: () => setTitle((current) => (current === '' ? trimmed : current)) }
        )
      }}
    >
      <div className="min-w-48 flex-1">
        <label htmlFor="add-task" className="sr-only">
          Agregar tarea
        </label>
        <Input
          ref={ref}
          id="add-task"
          autoFocus={autoFocus}
          placeholder={kind === 'paso' ? 'Agregar paso' : 'Agregar estadio'}
          value={title}
          maxLength={500}
          onChange={(event) => setTitle(event.target.value)}
        />
      </div>
      <SegmentedRadio
        name="add-task-kind"
        legend="Tipo de tarea"
        hideLegend
        options={KIND_OPTIONS}
        value={kind}
        onChange={setKind}
      />
    </form>
  )
})
