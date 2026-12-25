import { useId, useState, type ReactNode } from 'react'
import { acceleratorFromKeyPress, formatShortcut, validateShortcut } from '@shared/accelerator'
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
import { useWrite } from '@renderer/queries/projects'

/** "Cambiar atajo": press the new combination, then save. Refuses Ctrl+Espacio and taken ones. */
export function ShortcutDialog({ trigger }: { trigger: ReactNode }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const [candidate, setCandidate] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const save = useWrite('shortcut:set', { inlineError: true })
  const fieldId = useId()
  const problemId = useId()

  function reset(): void {
    setCandidate(null)
    setProblem(null)
    save.reset()
  }

  const error = problem ?? save.error?.message ?? null

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) reset()
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-6"
          onSubmit={(event) => {
            event.preventDefault()
            if (!candidate || problem) return
            save.mutate({ accelerator: candidate }, { onSuccess: () => setOpen(false) })
          }}
        >
          <div className="grid gap-1">
            <DialogTitle>Atajo para capturar</DialogTitle>
            <DialogDescription className="text-muted-foreground">
              Abre la captura desde cualquier programa.
            </DialogDescription>
          </div>
          <div className="grid gap-2">
            <label htmlFor={fieldId} className="font-medium">
              Apretá la combinación nueva
            </label>
            <input
              id={fieldId}
              readOnly
              value={candidate ? formatShortcut(candidate) : ''}
              placeholder="Por ejemplo, Ctrl+Alt+K"
              aria-invalid={error !== null || undefined}
              aria-describedby={error ? problemId : undefined}
              onKeyDown={(event) => {
                // Tab, Enter and Esc keep their usual job, so the dialog stays usable by keyboard.
                if (
                  ['Tab', 'Enter', 'Escape'].includes(event.key) &&
                  !event.ctrlKey &&
                  !event.altKey
                )
                  return
                event.preventDefault()
                const accelerator = acceleratorFromKeyPress(event)
                if (!accelerator) return
                save.reset()
                setCandidate(accelerator)
                setProblem(validateShortcut(accelerator))
              }}
              className="h-control w-full rounded-[var(--radius)] border border-input bg-background px-3 placeholder:text-muted-foreground aria-invalid:border-destructive"
            />
            {error && (
              <p id={problemId} role="alert" className="text-destructive">
                {error}
              </p>
            )}
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancelar</Button>
            </DialogClose>
            <Button
              type="submit"
              variant="primary"
              disabled={!candidate || problem !== null || save.isPending}
            >
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
