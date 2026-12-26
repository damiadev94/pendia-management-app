import { forwardRef, useId, useState } from 'react'
import type { TaskRecord } from '@shared/types'
import { Input } from '@renderer/components/ui/input'
import { useWrite } from '@renderer/queries/projects'

interface AddSubtaskFieldProps {
  projectId: number
  stage: TaskRecord
}

/** At the end of an estadio's subtasks. Enter adds and leaves the cursor ready for another. */
export const AddSubtaskField = forwardRef<HTMLInputElement, AddSubtaskFieldProps>(
  function AddSubtaskField({ projectId, stage }, ref) {
    const [title, setTitle] = useState('')
    const create = useWrite('tasks:create')
    const id = useId()

    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          const trimmed = title.trim()
          if (trimmed.length === 0) return
          setTitle('')
          create.mutate(
            { projectId, parentId: stage.id, title: trimmed },
            { onError: () => setTitle((current) => (current === '' ? trimmed : current)) }
          )
        }}
      >
        <label htmlFor={id} className="sr-only">
          Agregar subtarea a «{stage.title}»
        </label>
        <Input
          ref={ref}
          id={id}
          placeholder="Agregar subtarea"
          value={title}
          maxLength={500}
          onChange={(event) => setTitle(event.target.value)}
        />
      </form>
    )
  }
)
