import { InventoryIcon } from '@renderer/components/InventoryIcon'
import { StatusPill } from '@renderer/components/StatusPill'
import { Switch } from '@renderer/components/ui/switch'
import { WorkspaceLink } from '@renderer/components/WorkspaceLink'
import { toneOf, VpnDot } from '@renderer/features/vpns/VpnStatus'
import { useAccesses } from '@renderer/hooks/use-accesses'
import {
  useConnectionHealthEvents,
  useConnectionMonitor,
  useSetConnectionMonitoring
} from '@renderer/hooks/use-connection-health'
import { useConnectionHistory } from '@renderer/hooks/use-history'
import { useVpnProfiles, useVpnStates } from '@renderer/hooks/use-vpn'
import { accessTypeLabel, engineLabel } from '@renderer/lib/access-ui'
import { copyToClipboard } from '@renderer/lib/clipboard'
import { authMethodLabel, formatRelativeDate } from '@renderer/lib/connection-ui'
import { formatDuration } from '@renderer/lib/format-duration'
import { cn } from '@renderer/lib/utils'
import type { Connection } from '@shared/types'
import { ChevronRight, ShieldCheck } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/** Card used across the server page: title row, optional action, body. */
export function ServerCard({
  title,
  action,
  children,
  className
}: {
  title: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section className={cn('min-w-0 rounded-xl border border-border bg-surface p-4', className)}>
      <div className="mb-2.5 flex items-center gap-2.5">
        <h3 className="text-[13px] font-semibold text-muted">{title}</h3>
        {action ? <span className="ml-auto">{action}</span> : null}
      </div>
      {children}
    </section>
  )
}

function KeyValue({
  label,
  value,
  mono = false
}: {
  label: string
  value: React.ReactNode
  mono?: boolean
}): React.JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-border/70 py-2 text-[13px]">
      <span className="shrink-0 text-muted">{label}</span>
      <span
        className={cn('min-w-0 truncate text-right text-foreground', mono && 'font-mono text-xs')}
      >
        {value}
      </span>
    </div>
  )
}

export function useClientVpn(clientId: string | undefined): {
  name: string
  id: string
  status: Parameters<typeof toneOf>[0]
} | null {
  const { data: profiles = [] } = useVpnProfiles()
  const { data: states = [] } = useVpnStates()
  const profile = clientId ? profiles.find((p) => p.clientId === clientId) : undefined
  if (!profile) return null
  const state = states.find((s) => s.profileId === profile.id)
  return { name: profile.name, id: profile.id, status: state?.status ?? 'disconnected' }
}

export function ConnectionCard({
  connection,
  clientId,
  onEdit
}: {
  connection: Connection
  clientId: string | undefined
  onEdit?: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const vpn = useClientVpn(clientId)
  const command =
    connection.protocol === 'ssh'
      ? `ssh ${connection.username ? `${connection.username}@` : ''}${connection.host}${connection.port !== 22 ? ` -p ${connection.port}` : ''}`
      : `${connection.host}:${connection.port}`
  return (
    <ServerCard
      title={t('server.connection')}
      action={
        onEdit ? (
          <button type="button" className="text-xs text-accent hover:underline" onClick={onEdit}>
            {t('server.edit')}
          </button>
        ) : null
      }
    >
      <KeyValue label={t('server.user')} value={connection.username ?? '—'} mono />
      <KeyValue
        label={t('server.auth')}
        value={`${authMethodLabel(connection.authMethod)}${connection.credentialRef ? ` · ${t('server.vault')}` : ''}`}
      />
      <KeyValue label={t('server.port')} value={String(connection.port)} mono />
      <KeyValue label={t('server.system')} value={connection.os ?? '—'} />
      <KeyValue
        label="VPN"
        value={
          connection.vpnRequired
            ? vpn
              ? t('server.vpnAuto', { name: vpn.name })
              : t('server.vpnRequired')
            : t('server.vpnNone')
        }
      />
      <div className="mt-3 flex h-9 items-center gap-2 rounded-lg border border-border bg-background px-2.5 font-mono text-xs text-foreground">
        <span className="min-w-0 flex-1 truncate">{command}</span>
        <button
          type="button"
          className="shrink-0 text-[11px] text-accent hover:underline"
          onClick={() => void copyToClipboard(command, t('server.command'))}
          data-testid="server-copy-command"
        >
          {t('server.copy')}
        </button>
      </div>
    </ServerCard>
  )
}

export function LinkedCard({
  connection,
  clientId
}: {
  connection: Connection
  clientId: string | undefined
}): React.JSX.Element {
  const { t } = useTranslation()
  const { data: sameGroup = [] } = useAccesses({ groupId: connection.groupId })
  const { data: sameClient = [] } = useAccesses(clientId ? { clientId } : undefined)
  const vpn = useClientVpn(clientId)

  const items = useMemo(() => {
    const seen = new Set<string>()
    const list: Array<{
      id: string
      name: string
      detail: string
      access: (typeof sameGroup)[number]
    }> = []
    for (const access of sameGroup) {
      seen.add(access.id)
      list.push({
        id: access.id,
        name: access.name,
        detail: `${access.type === 'database' ? engineLabel(access.engine) : accessTypeLabel(access.type)} · ${t('server.sameGroup')}`,
        access
      })
    }
    for (const access of clientId ? sameClient : []) {
      if (seen.has(access.id) || list.length >= 5) continue
      list.push({
        id: access.id,
        name: access.name,
        detail: `${accessTypeLabel(access.type)} · ${t('server.sameClient')}`,
        access
      })
    }
    return list
  }, [sameGroup, sameClient, clientId, t])

  const row =
    'flex items-center gap-3 border-t border-border/70 py-2.5 text-[13px] transition-colors hover:text-accent'

  return (
    <ServerCard title={t('server.linked')}>
      {vpn ? (
        <WorkspaceLink to={`/vpns?vpn=${vpn.id}`} className={row} data-testid="server-linked-vpn">
          <ShieldCheck className="size-4 shrink-0 text-muted" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-foreground">{vpn.name}</span>
            <span className="flex items-center gap-1.5 text-xs text-muted">
              <VpnDot tone={toneOf(vpn.status)} />
              {connection.vpnRequired ? t('server.vpnStartsAlone') : t(`vpn.status.${vpn.status}`)}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
        </WorkspaceLink>
      ) : null}
      {items.map((item) => (
        <WorkspaceLink
          key={item.id}
          to={`/connections?access=${item.id}`}
          className={row}
          data-testid="server-linked-access"
        >
          <InventoryIcon
            className="size-4 shrink-0 text-muted"
            accessType={item.access.type}
            engine={item.access.type === 'database' ? item.access.engine : undefined}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-medium text-foreground">{item.name}</span>
            <span className="block truncate text-xs text-muted">{item.detail}</span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-faint" aria-hidden />
        </WorkspaceLink>
      ))}
      {!vpn && items.length === 0 ? (
        <p className="border-t border-border/70 pt-3 text-xs text-muted">
          {t('server.linkedEmpty')}
        </p>
      ) : null}
    </ServerCard>
  )
}

export function HealthCard({ connectionId }: { connectionId: string }): React.JSX.Element {
  const { t } = useTranslation()
  const monitor = useConnectionMonitor(connectionId)
  const setMonitoring = useSetConnectionMonitoring()
  const enabled = monitor?.enabled ?? false
  const { data: events = [] } = useConnectionHealthEvents(enabled ? connectionId : null)

  const latest = events[0]
  const lastDown = events.find((e) => e.newStatus === 'down')
  const upSince =
    monitor?.lastStatus === 'up'
      ? (events.find((e) => e.newStatus === 'up')?.occurredAt ?? null)
      : null
  const weekDowns = events.filter(
    (e) => e.newStatus === 'down' && Date.now() - new Date(e.occurredAt).getTime() < 7 * 86_400_000
  ).length

  const toggle = (
    <Switch
      checked={enabled}
      aria-label={t('server.health.monitor')}
      onCheckedChange={(checked) => setMonitoring.mutate({ connectionId, enabled: checked })}
      data-testid="server-health-toggle"
    />
  )

  if (!enabled) {
    return (
      <ServerCard title={t('server.health.title')} action={toggle}>
        <p className="text-[13px] text-muted">{t('server.health.off')}</p>
      </ServerCard>
    )
  }

  const down = monitor?.lastStatus === 'down'
  return (
    <ServerCard
      title={t('server.health.title')}
      action={
        <span className="flex items-center gap-3">
          <span className="text-[11px] text-faint">
            {monitor?.lastCheckedAt ? formatRelativeDate(monitor.lastCheckedAt) : '—'}
          </span>
          {toggle}
        </span>
      }
    >
      <div className="grid grid-cols-3 gap-3">
        <Metric
          value={latest?.latencyMs != null ? `${latest.latencyMs} ms` : '—'}
          label={t('server.health.latency')}
        />
        <Metric
          value={
            down
              ? t('server.health.down')
              : upSince
                ? formatUptime(Date.now() - new Date(upSince).getTime())
                : '—'
          }
          label={down ? t('server.health.now') : t('server.health.upFor')}
          tone={down ? 'error' : 'success'}
        />
        <Metric value={String(weekDowns)} label={t('server.health.weekDowns')} />
      </div>
      {lastDown?.errorMessage ? (
        <p className="mt-3 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
          {t('server.health.lastError', {
            when: formatRelativeDate(lastDown.occurredAt),
            error: lastDown.errorMessage
          })}
        </p>
      ) : null}
    </ServerCard>
  )
}

function Metric({
  value,
  label,
  tone
}: {
  value: string
  label: string
  tone?: 'success' | 'error'
}): React.JSX.Element {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2.5">
      <p
        className={cn(
          'truncate text-lg font-semibold tabular-nums text-foreground',
          tone === 'success' && 'text-emerald-400',
          tone === 'error' && 'text-red-400'
        )}
      >
        {value}
      </p>
      <p className="truncate text-[11px] text-muted">{label}</p>
    </div>
  )
}

type ServerEvent = { id: string; at: string; text: string; tone: 'success' | 'error' | 'neutral' }

export function useServerEvents(connectionId: string, limit?: number): ServerEvent[] {
  const { t } = useTranslation()
  const { data: history = [] } = useConnectionHistory({ connectionId, limit: limit ?? 100 })
  const monitor = useConnectionMonitor(connectionId)
  const { data: health = [] } = useConnectionHealthEvents(monitor?.enabled ? connectionId : null)
  return useMemo(() => {
    const list: ServerEvent[] = [
      ...history.map((h) => ({
        id: `h-${h.id}`,
        at: h.connectedAt,
        text: h.success
          ? h.durationMs != null
            ? t('server.events.sessionFor', { duration: formatDuration(h.durationMs) })
            : t('server.events.session')
          : t('server.events.failed', { error: h.errorMessage ?? '' }),
        tone: h.success ? ('neutral' as const) : ('error' as const)
      })),
      ...health.map((e) => ({
        id: `m-${e.id}`,
        at: e.occurredAt,
        text: e.newStatus === 'up' ? t('server.events.up') : t('server.events.down'),
        tone: e.newStatus === 'up' ? ('success' as const) : ('error' as const)
      }))
    ]
    list.sort((a, b) => b.at.localeCompare(a.at))
    return limit ? list.slice(0, limit) : list
  }, [history, health, limit, t])
}

export function EventsList({ events }: { events: ServerEvent[] }): React.JSX.Element {
  const { t } = useTranslation()
  if (events.length === 0) {
    return <p className="text-[13px] text-muted">{t('server.events.empty')}</p>
  }
  return (
    <ul>
      {events.map((e) => (
        <li
          key={e.id}
          className="flex items-center gap-3 border-t border-border/70 py-2 text-[13px]"
          data-testid="server-event"
        >
          <span className="w-20 shrink-0 font-mono text-xs text-muted">
            {formatRelativeDate(e.at)}
          </span>
          <span className="min-w-0 flex-1 truncate text-foreground">{e.text}</span>
          {e.tone !== 'neutral' ? (
            <StatusPill tone={e.tone}>
              {e.tone === 'success' ? t('server.events.okPill') : t('server.events.errorPill')}
            </StatusPill>
          ) : null}
        </li>
      ))}
    </ul>
  )
}

function formatUptime(ms: number): string {
  const hours = Math.floor(ms / 3_600_000)
  if (hours >= 48) return `${Math.floor(hours / 24)} d`
  if (hours >= 1) return `${hours} h`
  return `${Math.max(1, Math.floor(ms / 60_000))} min`
}
