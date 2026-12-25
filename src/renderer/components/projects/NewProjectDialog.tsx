import { useId, useState, type ReactElement } from 'react'
import { PROJECT_TYPES, type ProjectType } from '@shared/domain'
import { createProjectSchema } from '@shared/schemas'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger
} from '@renderer/components/ui/dialog'
import { Input } from '@renderer/components/ui/input'
import { SegmentedRadio } from '@renderer/components/ui/radio-group'
import { PROJECT_TYPE_LABEL } from '@renderer/lib/labels'
import { useWrite } from '@renderer/queries/projects'

const TYPE_OPTIONS = PROJECT_TYPES.map((type) => ({ value: type, label: PROJECT_TYPE_LABEL[type] }))

type FieldErrors = Partial<Record<'name' | 'purpose', string>>

interface NewProjectDialogProps {
  /** The button that opens the dialog. */
  children: ReactElement
  onCreated: (projectId: number) => void
}

/** "Nuevo proyecto" asks only for name and type; study projects also ask "Para qué". */
export function NewProjectDialog({
  children,
  onCreated
}: NewProjectDialogProps): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState<ProjectType>('trabajo')
  const [purpose, setPurpose] = useState('')
  const [errors, setErrors] = useState<FieldErrors>({})
  const create = useWrite('projects:create', { inlineError: true })
  const ids = { name: useId(), purpose: useId(), error: useId() }

  function reset(): void {
    setName('')
    setType('trabajo')
    setPurpose('')
    setErrors({})
    create.reset()
  }

  function submit(event: React.FormEvent): void {
    event.preventDefault()
    const input = { name, type, ...(type === 'estudio' ? { purpose } : {}) }
    const parsed = createProjectSchema.safeParse(input)
    if (!parsed.success) {
      const fieldErrors: FieldErrors = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0]
        if ((field === 'name' || field === 'purpose') && !fieldErrors[field]) {
          fieldErrors[field] = issue.message
        }
      }
      setErrors(fieldErrors)
      // Send focus to the first field with a problem.
      const firstInvalid = fieldErrors.name ? ids.name : ids.purpose
      document.getElementById(firstInvalid)?.focus()
      return
    }
    setErrors({})
    // mutateAsync: resolves even if this dialog unmounts when the list refreshes.
    create
      .mutateAsync(parsed.data)
      .then((project) => {
        setOpen(false)
        reset()
        onCreated(project.id)
      })
      .catch(() => {
        // Shown inline below from create.error; nothing else to do here.
      })
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) reset()
      }}
    >
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <form onSubmit={submit} noValidate className="grid gap-6">
          <div className="grid gap-1">
            <DialogTitle>Nuevo proyecto</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Solo el nombre y el tipo. El resto, después.
            </DialogDescription>
          </div>

          <div className="grid gap-2">
            <label htmlFor={ids.name} className="font-medium">
              Nombre
            </label>
            <Input
              id={ids.name}
              autoFocus
              value={name}
              maxLength={200}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? `${ids.name}-error` : undefined}
            />
            {errors.name && (
              <p id={`${ids.name}-error`} className="text-destructive">
                {errors.name}
              </p>
            )}
          </div>

          <SegmentedRadio
            name="new-project-type"
            legend="Tipo"
            options={TYPE_OPTIONS}
            value={type}
            onChange={setType}
          />

          {type === 'estudio' && (
            <div className="grid gap-2">
              <label htmlFor={ids.purpose} className="font-medium">
                Para qué
              </label>
              <Input
                id={ids.purpose}
                value={purpose}
                maxLength={500}
                placeholder="Por ejemplo: dar clases en inglés"
                onChange={(event) => setPurpose(event.target.value)}
                aria-invalid={errors.purpose ? true : undefined}
                aria-describedby={errors.purpose ? `${ids.purpose}-error` : undefined}
              />
              {errors.purpose && (
                <p id={`${ids.purpose}-error`} className="text-destructive">
                  {errors.purpose}
                </p>
              )}
            </div>
          )}

          {create.error && (
            <p id={ids.error} role="alert" className="text-destructive">
              {create.error.message}
            </p>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancelar</Button>
            </DialogClose>
            <Button type="submit" variant="primary" disabled={create.isPending}>
              Crear proyecto
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
