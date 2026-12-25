import * as React from 'react'
import { cn } from '@renderer/lib/utils'
import { fieldClassName } from './input'

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>): React.JSX.Element {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldClassName, 'min-h-24 py-2', className)}
      {...props}
    />
  )
}

export { Textarea }
