import { useId, useState } from 'react'
import { addDays } from '@shared/dates'
import type { TodayTask } from '@shared/types'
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
import { useWrite } from '@renderer/queries/projects'

/** "Otro día" for a leftover task (R8): pick the day; tomorrow by default. */
export function PlanOtherDayDialog({
  task,
  today
}: {
  task: TodayTask
  today: string
}): React.JSX.Element {
  const tomorrow = addDays(today, 1)
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState(tomorrow)
  const plan = useWrite('tasks:plan')
  const fieldId = useId()

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) setDay(tomorrow)
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" aria-label={`Otro día «${task.title}»`}>
          Otro día
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-6"
          onSubmit={(event) => {
            event.preventDefault()
            if (day < tomorrow) return
            plan.mutate({ taskId: task.id, day }, { onSuccess: () => setOpen(false) })
          }}
        >
          <div className="grid gap-1">
            <DialogTitle>¿Para qué día?</DialogTitle>
            <DialogDescription className="text-muted-foreground">{task.title}</DialogDescription>
          </div>
          <div className="grid gap-2">
            <label htmlFor={fieldId} className="font-medium">
              Día
            </label>
            <Input
              id={fieldId}
              type="date"
              min={tomorrow}
              required
              value={day}
              onChange={(event) => setDay(event.target.value)}
              className="w-auto"
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button>Cancelar</Button>
            </DialogClose>
            <Button type="submit" variant="primary" disabled={day === '' || day < tomorrow}>
              Planificar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
