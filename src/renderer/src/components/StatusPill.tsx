import { cn } from '@renderer/lib/utils'

export type StatusTone = 'success' | 'error' | 'warning' | 'neutral'

const TONES: Record<StatusTone, string> = {
  success: 'bg-emerald-500/15 text-emerald-400',
  error: 'bg-red-500/15 text-red-400',
  warning: 'bg-amber-500/15 text-amber-400',
  neutral: 'bg-surface-elevated text-muted'
}

/** One status label for the whole app: ok, failure, pending and the like. */
export function StatusPill({
  tone,
  children,
  className
}: {
  tone: StatusTone
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[11px] font-medium',
        TONES[tone],
        className
      )}
    >
      {children}
    </span>
  )
}
