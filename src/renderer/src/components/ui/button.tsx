import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-accent text-accent-foreground hover:opacity-90',
        secondary: 'bg-surface-elevated text-foreground hover:bg-border',
        ghost: 'hover:bg-surface-elevated text-foreground',
        outline: 'border border-border bg-transparent hover:bg-surface-elevated',
        destructive: 'bg-red-600/90 text-white hover:bg-red-600'
      },
      size: {
        /** Page and dialog actions. */
        default: 'h-9 px-4 text-[13px]',
        /** Toolbars, cards, section actions. */
        sm: 'h-8 px-3 text-xs',
        /** Dense rows: tables, lists, tab bars. */
        xs: 'h-7 px-2.5 text-xs [&_svg]:size-3.5',
        icon: 'size-9 px-0',
        'icon-sm': 'size-8 px-0',
        'icon-xs': 'size-7 px-0 [&_svg]:size-3.5'
      }
    },
    defaultVariants: {
      variant: 'default',
      size: 'default'
    }
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps): React.JSX.Element {
  return <button className={cn(buttonVariants({ variant, size, className }))} {...props} />
}

export { buttonVariants }
