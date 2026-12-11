import { EnvironmentBadge } from '@renderer/components/EnvironmentBadge'
import { environmentStatusColor, hasEnvironmentContext } from '@renderer/lib/environment-color'
import { cn } from '@renderer/lib/utils'
import { Folder, User } from 'lucide-react'

type SessionIdentityBarProps = {
  username?: string | null
  host?: string | null
  /** Chip with folder icon — connection/session title or environment name. */
  folderLabel: string
  environmentName?: string | null
  environmentColor?: string | null
  className?: string
  /** Sits immediately after the environment badge, before the right-hand group. */
  afterEnvironment?: React.ReactNode
  children?: React.ReactNode
}

export function SessionIdentityBar({
  username,
  host,
  folderLabel,
  environmentName,
  environmentColor,
  className,
  afterEnvironment,
  children
}: SessionIdentityBarProps): React.JSX.Element {
  const identity =
    username && host ? `${username}@${host}` : host ? host : username ? username : null
  const hasContext = Boolean(environmentName && hasEnvironmentContext(environmentName))
  const accent = hasContext ? environmentStatusColor(environmentName ?? '', environmentColor) : null

  return (
    <div
      className={cn(
        'flex h-10 shrink-0 items-center gap-2.5 border-b border-border bg-surface px-3',
        className
      )}
      style={accent ? { boxShadow: `inset 0 2px 0 ${accent}` } : undefined}
      data-testid="session-identity-bar"
    >
      <span className="inline-flex min-w-0 items-center gap-1.5 text-[12.5px] font-semibold text-foreground">
        <Folder className="size-3.5 shrink-0 text-muted" aria-hidden />
        <span className="truncate">{folderLabel}</span>
      </span>
      {identity ? (
        <span className="inline-flex min-w-0 items-center gap-1.5 font-mono text-[11.5px] text-muted">
          <User className="size-3 shrink-0" aria-hidden />
          <span className="truncate">{identity}</span>
        </span>
      ) : null}
      {hasContext && environmentName ? (
        <EnvironmentBadge
          name={environmentName}
          color={environmentColor}
          showFullName
          className="shrink-0"
        />
      ) : null}
      {afterEnvironment}
      {children ? <div className="ml-auto flex shrink-0 items-center gap-1">{children}</div> : null}
    </div>
  )
}
