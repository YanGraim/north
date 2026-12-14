import {
  environmentStatusColor,
  hasEnvironmentContext,
  isProductionEnvironment
} from '@renderer/lib/environment-color'
import { cn } from '@renderer/lib/utils'
import { useUiStore } from '@renderer/stores/ui-store'

type SessionIdentityBarProps = {
  clientName?: string | null
  /** Connection or collection name; the client comes before it. */
  title: string
  username?: string | null
  host?: string | null
  environmentName?: string | null
  environmentColor?: string | null
  className?: string
  /** Sits immediately after the environment, before the right-hand group. */
  afterEnvironment?: React.ReactNode
  children?: React.ReactNode
}

/** Where am I: client / name, address and environment, on top of every session. */
export function SessionIdentityBar({
  clientName,
  title,
  username,
  host,
  environmentName,
  environmentColor,
  className,
  afterEnvironment,
  children
}: SessionIdentityBarProps): React.JSX.Element {
  const identity = username && host ? `${username}@${host}` : host || username || null
  const hasContext = Boolean(environmentName && hasEnvironmentContext(environmentName))
  const accent = hasContext ? environmentStatusColor(environmentName ?? '', environmentColor) : null
  const productionBand = useUiStore((s) => s.productionBand)
  const production = productionBand && isProductionEnvironment(environmentName ?? '')

  return (
    <div
      className={cn(
        '@container flex h-10 shrink-0 items-center gap-2.5 border-b border-border bg-deep px-3.5 text-[13px]',
        production && 'border-b-red-500/60 bg-red-500/10 shadow-[inset_0_2px_0_#ef4444]',
        className
      )}
      data-testid="session-identity-bar"
      data-production={production || undefined}
    >
      <span
        aria-hidden
        className="h-[18px] w-[3px] shrink-0 rounded-sm bg-border-strong group-data-[carded=true]/pane:hidden"
        style={accent ? { backgroundColor: accent } : undefined}
      />
      {clientName ? (
        <>
          <span className="max-w-40 shrink truncate text-muted">{clientName}</span>
          <span className="text-faint" aria-hidden>
            /
          </span>
        </>
      ) : null}
      <strong className="min-w-0 truncate font-semibold text-foreground">{title}</strong>
      {identity ? (
        <span className="hidden min-w-0 truncate font-mono text-[12px] text-faint @lg:inline">
          {identity}
        </span>
      ) : null}
      {environmentName ? (
        <span
          className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-semibold text-muted"
          style={accent ? { color: accent } : undefined}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {environmentName}
        </span>
      ) : null}
      {afterEnvironment}
      {children ? (
        <div className="ml-auto flex shrink-0 items-center gap-1.5">{children}</div>
      ) : null}
    </div>
  )
}
