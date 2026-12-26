import type { ProjectType } from '@shared/domain'
import { cn } from '@renderer/lib/utils'
import { PROJECT_TYPE_LABEL, PROJECT_TYPE_SWATCH } from '@renderer/lib/labels'

/** The theme color always goes with its word, never alone (DESIGN.md §3.1). */
export function TypeLabel({
  type,
  className
}: {
  type: ProjectType
  className?: string
}): React.JSX.Element {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <span
        aria-hidden
        className={cn(
          'size-2.5 shrink-0 rounded-[var(--radius-swatch)]',
          PROJECT_TYPE_SWATCH[type]
        )}
      />
      {PROJECT_TYPE_LABEL[type]}
    </span>
  )
}
