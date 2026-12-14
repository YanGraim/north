import { cn } from '@renderer/lib/utils'
import type * as React from 'react'

/**
 * The standard block for settings and edit forms: title, optional hint, fields,
 * and the actions in a footer aligned right. Every config screen uses it.
 */
export function FormCard({
  title,
  description,
  footer,
  tone = 'default',
  className,
  children
}: {
  title: string
  description?: string
  footer?: React.ReactNode
  tone?: 'default' | 'danger'
  className?: string
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <section
      className={cn(
        'rounded-xl border bg-surface',
        tone === 'danger' ? 'border-red-500/30' : 'border-border',
        className
      )}
    >
      <header className="px-5 pt-4">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
      </header>
      {children ? (
        <div className="space-y-4 px-5 pt-4 pb-5">{children}</div>
      ) : (
        <div className="pb-4" />
      )}
      {footer ? (
        <footer className="flex items-center justify-end gap-2 border-t border-border px-5 py-3">
          {footer}
        </footer>
      ) : null}
    </section>
  )
}
