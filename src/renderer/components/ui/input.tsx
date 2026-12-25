import * as React from 'react'
import { cn } from '@renderer/lib/utils'

export const fieldClassName =
  'w-full min-w-0 rounded-[var(--radius)] border border-input bg-background px-3 text-body placeholder:text-muted-foreground disabled:opacity-50 aria-invalid:border-destructive'

function Input({ className, ...props }: React.ComponentProps<'input'>): React.JSX.Element {
  return (
    <input data-slot="input" className={cn(fieldClassName, 'h-control', className)} {...props} />
  )
}

export { Input }
