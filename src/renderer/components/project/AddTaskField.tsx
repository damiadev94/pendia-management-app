import { forwardRef, useState } from 'react'
import { Input } from '@renderer/components/ui/input'
import { useWrite } from '@renderer/queries/projects'

interface AddTaskFieldProps {
  projectId: number
  autoFocus: boolean
}

/** Always visible at the top of the list. Enter adds and leaves the cursor ready for another. */
export const AddTaskField = forwardRef<HTMLInputElement, AddTaskFieldProps>(function AddTaskField(
  { projectId, autoFocus },
  ref
) {
  const [title, setTitle] = useState('')
  const create = useWrite('tasks:create')

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        const trimmed = title.trim()
        if (trimmed.length === 0) return
        // Clear at once so the next task can be typed while this one saves.
        setTitle('')
        create.mutate(
          { projectId, title: trimmed },
          { onError: () => setTitle((current) => (current === '' ? trimmed : current)) }
        )
      }}
    >
      <label htmlFor="add-task" className="sr-only">
        Agregar tarea
      </label>
      <Input
        ref={ref}
        id="add-task"
        autoFocus={autoFocus}
        placeholder="Agregar tarea"
        value={title}
        maxLength={500}
        onChange={(event) => setTitle(event.target.value)}
      />
    </form>
  )
})
