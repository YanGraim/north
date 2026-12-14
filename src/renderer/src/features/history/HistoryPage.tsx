import { EmptyState } from '@renderer/components/EmptyState'
import { PageHeader } from '@renderer/components/PageHeader'
import { StatusPill } from '@renderer/components/StatusPill'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { useConnections } from '@renderer/hooks/use-connections'
import { useConnectionHistory } from '@renderer/hooks/use-history'
import { useOrgLookup } from '@renderer/hooks/use-org-lookup'
import { formatDayHeading } from '@renderer/lib/connection-ui'
import { formatDuration } from '@renderer/lib/format-duration'
import { cn } from '@renderer/lib/utils'
import type { ConnectionHistoryEntry } from '@shared/types'
import { History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'

const PERIODS = ['today', 'week', 'month', 'all'] as const
type Period = (typeof PERIODS)[number]

const DAY_MS = 86_400_000

function periodStart(period: Period): number {
  if (period === 'all') return 0
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  if (period === 'week') return start.getTime() - 6 * DAY_MS
  if (period === 'month') return start.getTime() - 29 * DAY_MS
  return start.getTime()
}

type Row = {
  entry: ConnectionHistoryEntry
  item: string
  client: string
  environment: string
  href: string
}

export function HistoryPage(): React.JSX.Element {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<Period>('week')
  const { data: entries = [], isLoading, isError } = useConnectionHistory({ limit: 500 })
  const { data: connections = [] } = useConnections()
  const { data: accesses = [] } = useAccesses()
  const { resolveGroup } = useOrgLookup()

  const rows = useMemo((): Row[] => {
    const connectionsById = new Map(connections.map((c) => [c.id, c]))
    const accessesById = new Map(accesses.map((a) => [a.id, a]))
    const since = periodStart(period)
    return entries
      .filter((e) => new Date(e.connectedAt).getTime() >= since)
      .map((entry) => {
        const target = entry.accessId
          ? accessesById.get(entry.accessId)
          : entry.connectionId
            ? connectionsById.get(entry.connectionId)
            : undefined
        const org = target?.groupId ? resolveGroup(target.groupId) : null
        return {
          entry,
          item: target?.name ?? t('historyPage.removed'),
          client: org?.client?.name ?? '—',
          environment: org?.environment?.name ?? '',
          href: entry.accessId
            ? `/connections?access=${entry.accessId}`
            : `/connections?connection=${entry.connectionId}`
        }
      })
  }, [entries, connections, accesses, resolveGroup, period, t])

  const groups = useMemo(() => groupByDay(rows), [rows])
  const failures = rows.filter((r) => !r.entry.success).length

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={t('historyPage.title')}
        subtitle={t('historyPage.subtitle')}
        actions={
          <fieldset
            aria-label={t('historyPage.period')}
            className="m-0 flex gap-0.5 rounded-lg border border-border bg-background p-0.5"
          >
            {PERIODS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={period === id}
                onClick={() => setPeriod(id)}
                data-testid={`history-period-${id}`}
                className={cn(
                  'h-7 rounded-md px-3 text-xs',
                  period === id
                    ? 'bg-surface-elevated text-foreground'
                    : 'text-muted hover:text-foreground'
                )}
              >
                {t(`historyPage.periods.${id}`)}
              </button>
            ))}
          </fieldset>
        }
      />

      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-6 px-8 py-6">
          {isLoading ? (
            <div className="space-y-3">
              {['h1', 'h2', 'h3', 'h4', 'h5'].map((id) => (
                <Skeleton key={id} className="h-12 w-full" />
              ))}
            </div>
          ) : null}

          {isError ? (
            <EmptyState
              icon={History}
              title={t('historyPage.loadError')}
              description={t('historyPage.loadErrorHint')}
            />
          ) : null}

          {!isLoading && !isError && rows.length === 0 ? (
            <EmptyState
              icon={History}
              title={t('historyPage.empty')}
              description={t('historyPage.emptyHint')}
            />
          ) : null}

          {rows.length > 0 ? (
            <p className="text-xs text-muted">
              {t('historyPage.summary', { count: rows.length })}
              {failures > 0 ? ` · ${t('historyPage.failures', { count: failures })}` : ''}
            </p>
          ) : null}

          {groups.map((group) => (
            <section key={group.dayKey} className="space-y-2">
              <h2 className="text-[13px] font-semibold text-foreground">{group.label}</h2>
              <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                {group.rows.map((row) => (
                  <li key={row.entry.id}>
                    <Link
                      to={row.href}
                      data-testid="history-row"
                      className="grid grid-cols-[3.5rem_10rem_12rem_minmax(0,1fr)_auto] items-center gap-4 px-4 py-2.5 text-[13px] transition-colors hover:bg-surface-elevated"
                    >
                      <span className="font-mono text-xs text-muted tabular-nums">
                        {formatTime(row.entry.connectedAt)}
                      </span>
                      <span className="truncate text-muted">
                        {row.client}
                        {row.environment ? (
                          <span className="text-faint"> · {row.environment}</span>
                        ) : null}
                      </span>
                      <span className="truncate font-medium text-foreground">{row.item}</span>
                      <span className="truncate text-muted">
                        {row.entry.success
                          ? row.entry.durationMs != null
                            ? t('historyPage.sessionFor', {
                                duration: formatDuration(row.entry.durationMs)
                              })
                            : t('historyPage.sessionOpened')
                          : (row.entry.errorMessage ?? t('historyPage.failedToConnect'))}
                      </span>
                      <StatusPill tone={row.entry.success ? 'success' : 'error'}>
                        {row.entry.success ? t('historyPage.ok') : t('historyPage.failed')}
                      </StatusPill>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </ScrollArea>
    </div>
  )
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function groupByDay(rows: Row[]): Array<{ dayKey: string; label: string; rows: Row[] }> {
  const map = new Map<string, Row[]>()
  for (const row of rows) {
    const date = new Date(row.entry.connectedAt)
    const dayKey = Number.isNaN(date.getTime())
      ? row.entry.connectedAt
      : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
    map.set(dayKey, [...(map.get(dayKey) ?? []), row])
  }
  return Array.from(map.entries()).map(([dayKey, list]) => ({
    dayKey,
    label: formatDayHeading(list[0]?.entry.connectedAt ?? dayKey),
    rows: list
  }))
}
