import { useAccesses } from '@renderer/hooks/use-accesses'
import { useConnections } from '@renderer/hooks/use-connections'
import { useEnvironments } from '@renderer/hooks/use-environments'
import { useClientFilters } from '@renderer/hooks/use-route-selection'
import { environmentStatusColor, hasEnvironmentContext } from '@renderer/lib/environment-color'
import { cn } from '@renderer/lib/utils'
import type { Environment } from '@shared/types'
import { useTranslation } from 'react-i18next'

type ClientHeaderProps = {
  clientId: string
  clientName: string
  actions?: React.ReactNode
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  return (parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2)).toUpperCase()
}

function EnvTab({
  environment,
  active,
  onSelect
}: {
  environment: Environment
  active: boolean
  onSelect: () => void
}): React.JSX.Element {
  const { data: connections = [] } = useConnections({ environmentId: environment.id })
  const { data: accesses = [] } = useAccesses({ environmentId: environment.id })
  const color = hasEnvironmentContext(environment.name)
    ? environmentStatusColor(environment.name, environment.color)
    : null
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      data-testid={`client-env-tab-${environment.id}`}
      onClick={onSelect}
      className={cn(
        '-mb-px flex h-9 shrink-0 items-center gap-2 border-b-2 text-[13px] transition-colors',
        active
          ? 'font-semibold text-foreground'
          : 'border-transparent text-muted hover:text-foreground'
      )}
      style={active ? { borderColor: color ?? 'var(--color-accent)' } : undefined}
    >
      {color ? (
        <span className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
      ) : null}
      <span className="max-w-[12rem] truncate">{environment.name}</span>
      <span className="font-normal text-muted">{connections.length + accesses.length}</span>
    </button>
  )
}

/** Client page header: identity, primary actions and one underline tab per environment. */
export function ClientHeader({
  clientId,
  clientName,
  actions
}: ClientHeaderProps): React.JSX.Element {
  const { t } = useTranslation()
  const { data: environments = [] } = useEnvironments(clientId)
  const { environmentId, setEnvironmentId } = useClientFilters()

  return (
    <div className="shrink-0 border-b border-border px-6 pt-5">
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden
          className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-elevated text-[13px] font-semibold text-foreground/85"
        >
          {initials(clientName)}
        </span>
        <h1 className="min-w-0 flex-1 truncate text-[20px] font-semibold tracking-tight text-foreground">
          {clientName}
        </h1>
        <div className="flex shrink-0 items-center gap-1">{actions}</div>
      </div>
      <div
        role="tablist"
        aria-label={t('clientPage.environmentsLabel')}
        className="mt-4 flex gap-5 overflow-x-auto [scrollbar-width:none]"
      >
        {environments.map((environment) => (
          <EnvTab
            key={environment.id}
            environment={environment}
            active={environmentId === environment.id}
            onSelect={() => setEnvironmentId(environment.id)}
          />
        ))}
        <button
          type="button"
          role="tab"
          aria-selected={!environmentId}
          data-testid="client-env-tab-all"
          onClick={() => setEnvironmentId(null)}
          className={cn(
            '-mb-px flex h-9 shrink-0 items-center border-b-2 text-[13px] transition-colors',
            !environmentId
              ? 'border-accent font-semibold text-foreground'
              : 'border-transparent text-muted hover:text-foreground'
          )}
        >
          {t('clientPage.allEnvironments')}
        </button>
      </div>
    </div>
  )
}
