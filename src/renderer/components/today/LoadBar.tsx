import { formatDuration } from '@shared/format'
import type { DayLoad } from '@shared/types'
import { cn } from '@renderer/lib/utils'

const GROUPS = [
  { key: 'trabajo', label: 'Trabajo', swatch: 'bg-trabajo' },
  { key: 'estudio', label: 'Estudio', swatch: 'bg-estudio' },
  { key: 'otras', label: 'Otras', swatch: 'bg-propio' }
] as const

/**
 * Rule R7: planned hours against capacity. The bar is decoration; the text below says
 * everything (DESIGN.md: color never informs alone). Going over warns, never blocks.
 */
export function LoadBar({ load }: { load: DayLoad }): React.JSX.Element {
  const scale = Math.max(load.capacityMinutes, load.plannedMinutes, 1)
  const capacityAt = (load.capacityMinutes / scale) * 100
  const groups = GROUPS.filter((group) => load.byGroup[group.key] > 0)

  return (
    <div className="grid gap-2">
      <p>
        <span className="font-medium tabular-nums">{formatDuration(load.plannedMinutes)}</span>{' '}
        planificadas de <span className="tabular-nums">{formatDuration(load.capacityMinutes)}</span>
        {load.overMinutes > 0 && (
          <>
            {'. '}
            <span className="font-medium text-warning">
              Te pasaste {formatDuration(load.overMinutes)}
            </span>
          </>
        )}
      </p>

      <div aria-hidden className="relative h-2 w-full max-w-xl rounded-full bg-surface">
        <div className="flex h-full overflow-hidden rounded-full">
          {groups.map((group) => (
            <div
              key={group.key}
              className={group.swatch}
              style={{ width: `${(load.byGroup[group.key] / scale) * 100}%` }}
            />
          ))}
        </div>
        {load.overMinutes > 0 && (
          <div
            className="absolute -top-1 h-4 w-0.5 bg-foreground"
            style={{ left: `${capacityAt}%` }}
          />
        )}
      </div>

      {(groups.length > 0 || load.unestimatedCount > 0) && (
        <p className="flex flex-wrap gap-x-4 gap-y-1 text-secondary text-muted-foreground">
          {groups.map((group, index) => (
            <span key={group.key} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className={cn('size-2 rounded-[var(--radius-swatch)]', group.swatch)}
              />
              {group.label} {formatDuration(load.byGroup[group.key])}
              {index < groups.length - 1 ? ',' : ''}
            </span>
          ))}
          {load.unestimatedCount > 0 && (
            <span>
              {load.unestimatedCount === 1
                ? '1 tarea sin duración'
                : `${load.unestimatedCount} tareas sin duración`}
            </span>
          )}
        </p>
      )}
    </div>
  )
}
