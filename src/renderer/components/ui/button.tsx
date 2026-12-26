import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '@renderer/lib/utils'

// Based on shadcn/ui, adapted to DESIGN.md: 44 px controls, tokens only.
// Focus ring comes from the global :focus-visible rule.
const buttonVariants = cva(
  'inline-flex shrink-0 cursor-default items-center justify-center gap-2 rounded-[var(--radius)] font-medium whitespace-nowrap select-none disabled:pointer-events-none disabled:opacity-50 aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        primary:
          'bg-primary [background-image:var(--primary-image)] text-primary-foreground shadow-[var(--shadow-control)] hover:brightness-90',
        secondary: 'border border-input bg-background hover:bg-surface',
        ghost: 'hover:bg-surface',
        destructive: 'bg-destructive text-primary-foreground hover:bg-destructive/90'
      },
      size: {
        default: 'h-control px-4',
        icon: 'size-8'
      }
    },
    defaultVariants: { variant: 'secondary', size: 'default' }
  }
)

type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & { asChild?: boolean }

function Button({
  className,
  variant,
  size,
  asChild = false,
  type = 'button',
  ...props
}: ButtonProps): React.JSX.Element {
  const Component = asChild ? Slot.Root : 'button'
  return (
    <Component
      data-slot="button"
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
}

export { Button }
