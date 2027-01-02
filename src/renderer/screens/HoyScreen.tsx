import { useEffect, useId, useRef, useState } from 'react'
import { MAX_TOP_TASKS_PER_DAY } from '@shared/domain'
import { formatLongDay } from '@shared/dates'
import { formatDuration, plural } from '@shared/format'
import type { TodayTask } from '@shared/types'
import { CaptureBox } from '@renderer/components/capture/CaptureBox'
import { EmptyState } from '@renderer/components/EmptyState'
import { Loading } from '@renderer/components/Loading'
import { InboxSheet } from '@renderer/components/inbox/InboxSheet'
import { ChooseTasksSheet } from '@renderer/components/today/ChooseTasksSheet'
import { LoadBar } from '@renderer/components/today/LoadBar'
import { PlanOtherDayDialog } from '@renderer/components/today/PlanOtherDayDialog'
import { TodaySidebar } from '@renderer/components/today/TodaySidebar'
import { TodayTaskRow } from '@renderer/components/today/TodayTaskRow'
import { Button } from '@renderer/components/ui/button'
import { useToday } from '@renderer/lib/today'
import { useFocusOnMount } from '@renderer/lib/use-focus-on-mount'
import type { Navigate } from '@renderer/navigation'
import { useWrite } from '@renderer/queries/projects'
import { useTodayView } from '@renderer/queries/today'

export function HoyScreen({ onNavigate }: { onNavigate: Navigate }): React.JSX.Element {
  const today = useToday()
  const { data: view, isError } = useTodayView(today)
  const titleRef = useRef<HTMLHeadingElement>(null)
  useFocusOnMount(titleRef)
  const limitNoteId = useId()

  // When an action takes a row out of its list, focus stays at the same place in that list.
  const pendingFocus = useRef<{ list: string; index: number } | null>(null)
  function keepFocusInList(event: React.MouseEvent<HTMLElement>): void {
    const row = event.currentTarget.closest('li')
    const list = row?.closest('ul')
    if (!row || !list?.id) return
    pendingFocus.current = { list: list.id, index: Array.from(list.children).indexOf(row) }
  }
  useEffect(() => {
    const target = pendingFocus.current
    if (!target || !view) return
    pendingFocus.current = null
    const rows = document.getElementById(target.list)?.children
    const row = rows?.[Math.min(target.index, rows.length - 1)]
    const focusable = row?.querySelector<HTMLElement>('button, [role="checkbox"]')
    if (focusable) focusable.focus()
    else titleRef.current?.focus()
  }, [view])

  const plan = useWrite('tasks:plan')
  const setTop = useWrite('tasks:setTop')
  const clearTop = useWrite('tasks:clearTop')
  const remove = useWrite('tasks:delete')

  const [inboxOpen, setInboxOpen] = useState(false)

  // DESIGN.md order: capture, the day with its planned hours, then the lists.
  // A real element, not a fragment: React unwraps a lone fragment, which would remount the
  // title (and drop its focus) when the data arrives.
  const plannedCount = view ? view.top.length + view.others.length : 0
  const header = (
    <div className="hero">
      <div className="hero-bar flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 ref={titleRef} tabIndex={-1} className="hero-title">
            Hoy
          </h1>
          <p className="hero-date">{formatLongDay(today)}</p>
          {view && plannedCount > 0 && (
            <p className="hero-summary">
              {plural(plannedCount, 'tarea', 'tareas')}
              {view.load.plannedMinutes > 0 && `, ${formatDuration(view.load.plannedMinutes)}`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <InboxSheet open={inboxOpen} onOpenChange={setInboxOpen} />
          <ChooseTasksSheet day={today} primary />
        </div>
      </div>
      <div className="mt-5">
        <CaptureBox today={today} onOpenInbox={() => setInboxOpen(true)} />
      </div>
    </div>
  )

  if (!view)
    return (
      <section aria-label="Hoy">
        {header}
        {!isError && <Loading />}
      </section>
    )

  const plannedToday = [...view.top, ...view.others]
  const topIsFull = view.top.length >= MAX_TOP_TASKS_PER_DAY
  const allDone = plannedToday.length > 0 && plannedToday.every((task) => task.doneAt !== null)

  const removeFromToday = (task: TodayTask): React.JSX.Element => (
    <Button
      variant="ghost"
      aria-label={`Sacar de hoy «${task.title}»`}
      onClick={(event) => {
        keepFocusInList(event)
        plan.mutate({ taskId: task.id, day: null })
      }}
    >
      Sacar de hoy
    </Button>
  )

  return (
    <section aria-label="Hoy" className="@container">
      {header}

      <div className="mt-[var(--stack-gap)] grid items-start gap-[var(--stack-gap)] @3xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="grid min-w-0 gap-[var(--stack-gap)]">
          {plannedToday.length > 0 && (
            <div className="card">
              <LoadBar load={view.load} />
            </div>
          )}

          {plannedToday.length === 0 && view.leftover.length === 0 && (
            <div className="card">
              <EmptyState
                message="Todavía no elegiste nada para hoy."
                action={<ChooseTasksSheet day={today} />}
              />
            </div>
          )}
          {allDone && <p className="text-section font-medium">Listo por hoy.</p>}

          {view.top.length > 0 && (
            <section aria-labelledby="top-title" className="card">
              <h2 id="top-title" className="card-title mb-2">
                Prioridad
              </h2>
              <ul id="today-top" className="border-t border-border">
                {view.top.map((task) => (
                  <TodayTaskRow
                    key={task.id}
                    task={task}
                    prominent
                    actions={
                      <>
                        <Button
                          variant="ghost"
                          aria-label={`Quitar prioridad a «${task.title}»`}
                          onClick={(event) => {
                            keepFocusInList(event)
                            clearTop.mutate({ taskId: task.id })
                          }}
                        >
                          Quitar prioridad
                        </Button>
                        {removeFromToday(task)}
                      </>
                    }
                  />
                ))}
              </ul>
            </section>
          )}

          {view.others.length > 0 && (
            <section aria-labelledby="others-title" className="card">
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="others-title" className="card-title">
                  Si queda tiempo
                </h2>
                {topIsFull && (
                  <p id={limitNoteId} className="text-secondary text-muted-foreground">
                    Ya elegiste tres
                  </p>
                )}
              </div>
              <ul id="today-others" className="border-t border-border">
                {view.others.map((task) => (
                  <TodayTaskRow
                    key={task.id}
                    task={task}
                    actions={
                      <>
                        {task.doneAt === null && (
                          <Button
                            variant="ghost"
                            aria-label={`Priorizar «${task.title}»`}
                            // Focusable while disabled, so the reason can be read (R2).
                            aria-disabled={topIsFull || undefined}
                            aria-describedby={topIsFull ? limitNoteId : undefined}
                            onClick={(event) => {
                              if (topIsFull) return
                              keepFocusInList(event)
                              setTop.mutate({ taskId: task.id, day: today })
                            }}
                          >
                            Priorizar
                          </Button>
                        )}
                        {removeFromToday(task)}
                      </>
                    }
                  />
                ))}
              </ul>
            </section>
          )}

          {view.leftover.length > 0 && (
            <section aria-labelledby="leftover-title" className="card">
              <h2 id="leftover-title" className="card-title mb-2">
                Quedó de antes
              </h2>
              <p className="mb-2 text-secondary text-muted-foreground">
                Estaban planificadas y no se hicieron. Decidí qué hacer con cada una.
              </p>
              <ul id="today-leftover" className="border-t border-border">
                {view.leftover.map((task) => (
                  <TodayTaskRow
                    key={task.id}
                    task={task}
                    showPlannedDay
                    completable={false}
                    actions={
                      <>
                        <Button
                          variant="ghost"
                          aria-label={`Hoy «${task.title}»`}
                          onClick={(event) => {
                            keepFocusInList(event)
                            plan.mutate({ taskId: task.id, day: today })
                          }}
                        >
                          Hoy
                        </Button>
                        <PlanOtherDayDialog task={task} today={today} />
                        <Button
                          variant="ghost"
                          aria-label={`Borrar «${task.title}»`}
                          onClick={(event) => {
                            keepFocusInList(event)
                            remove.mutate({ taskId: task.id })
                          }}
                        >
                          Borrar
                        </Button>
                      </>
                    }
                  />
                ))}
              </ul>
            </section>
          )}
        </div>

        <TodaySidebar view={view} onNavigate={onNavigate} />
      </div>
    </section>
  )
}
