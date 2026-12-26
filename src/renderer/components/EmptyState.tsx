import type { ReactNode } from 'react'

export function EmptyState({
  message,
  action
}: {
  message: string
  action?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col items-start gap-4 py-4">
      <p className="text-section">{message}</p>
      {action}
    </div>
  )
}
