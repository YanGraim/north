import { EmptyState } from '@renderer/components/EmptyState'
import { PageHeader } from '@renderer/components/PageHeader'
import { StatusPill } from '@renderer/components/StatusPill'
import { Button, buttonVariants } from '@renderer/components/ui/button'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { WorkspaceLink } from '@renderer/components/WorkspaceLink'
import {
  EVENT_KINDS,
  type EventKind,
  type TimelineEvent,
  timelineCsv,
  useTimeline
} from '@renderer/features/history/use-timeline'
import { formatDayHeading } from '@renderer/lib/connection-ui'
import { cn } from '@renderer/lib/utils'
import { Download, History, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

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

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  testId
}: {
  label: string
  value: T
  options: ReadonlyArray<{ id: T; label: string; count?: number }>
  onChange: (id: T) => void
  testId: string
}): React.JSX.Element {
  return (
    <fieldset
      aria-label={label}
      className="m-0 flex gap-0.5 rounded-lg border border-border bg-background p-0.5"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
          data-testid={`${testId}-${o.id}`}
          className={cn(
            'h-7 rounded-md px-3 text-xs',
            value === o.id
              ? 'bg-surface-elevated text-foreground'
              : 'text-muted hover:text-foreground'
          )}
        >
          {o.label}
          {o.count != null ? <span className="ml-1.5 text-faint">{o.count}</span> : null}
        </button>
      ))}
    </fieldset>
  )
}

export function HistoryPage(): React.JSX.Element {
  const { t } = useTranslation()
  const [period, setPeriod] = useState<Period>('week')
  const [kind, setKind] = useState<EventKind | 'all'>('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const { events, isLoading, isError } = useTimeline()

  const inPeriod = useMemo(() => {
    const since = periodStart(period)
    return events.filter((e) => new Date(e.at).getTime() >= since)
  }, [events, period])
  const rows = useMemo(
    () => (kind === 'all' ? inPeriod : inPeriod.filter((e) => e.kind === kind)),
    [inPeriod, kind]
  )
  const groups = useMemo(() => groupByDay(rows), [rows])
  const selected = rows.find((e) => e.id === selectedId) ?? null
  const failures = rows.filter((r) => r.tone === 'error').length

  function exportCsv(): void {
    const blob = new Blob([timelineCsv(rows, t)], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `north-historico-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={t('historyPage.title')}
        subtitle={t('historyPage.subtitle')}
        actions={
          <>
            <Segmented
              label={t('historyPage.period')}
              value={period}
              onChange={setPeriod}
              testId="history-period"
              options={PERIODS.map((id) => ({ id, label: t(`historyPage.periods.${id}`) }))}
            />
            <Button
              variant="outline"
              onClick={exportCsv}
              disabled={rows.length === 0}
              data-testid="history-export"
            >
              <Download aria-hidden />
              {t('historyPage.export')}
            </Button>
          </>
        }
      />

      <div className="flex min-h-0 flex-1">
        <ScrollArea className="min-h-0 min-w-0 flex-1">
          <div className="space-y-5 px-8 py-6">
            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                label={t('historyPage.kind')}
                value={kind}
                onChange={setKind}
                testId="history-kind"
                options={[
                  { id: 'all' as const, label: t('historyPage.kinds.all'), count: inPeriod.length },
                  ...EVENT_KINDS.map((id) => ({
                    id,
                    label: t(`historyPage.kinds.${id}`),
                    count: inPeriod.filter((e) => e.kind === id).length
                  }))
                ]}
              />
              {rows.length > 0 ? (
                <p className="text-xs text-muted">
                  {t('historyPage.summary', { count: rows.length })}
                  {failures > 0 ? ` · ${t('historyPage.failures', { count: failures })}` : ''}
                </p>
              ) : null}
            </div>

            {isLoading ? (
              <div className="space-y-3">
                {['h1', 'h2', 'h3', 'h4'].map((id) => (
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

            {groups.map((group) => (
              <section key={group.dayKey} className="space-y-2">
                <h2 className="text-[13px] font-semibold text-foreground">{group.label}</h2>
                <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
                  {group.rows.map((row) => (
                    <li key={row.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedId(row.id === selectedId ? null : row.id)}
                        aria-pressed={row.id === selectedId}
                        data-testid="history-row"
                        className={cn(
                          'grid w-full grid-cols-[3.5rem_9rem_10rem_minmax(0,1fr)_auto] items-center gap-4 px-4 py-2.5 text-left text-[13px] transition-colors hover:bg-surface-elevated',
                          row.id === selectedId && 'bg-surface-elevated'
                        )}
                      >
                        <span className="font-mono text-xs text-muted tabular-nums">
                          {formatTime(row.at)}
                        </span>
                        <span className="truncate text-muted">
                          {row.client}
                          {row.environment ? (
                            <span className="text-faint"> · {row.environment}</span>
                          ) : null}
                        </span>
                        <span className="truncate font-medium text-foreground">{row.item}</span>
                        <span className="truncate text-muted">{row.text}</span>
                        <StatusPill tone={row.tone === 'neutral' ? 'neutral' : row.tone}>
                          {t(`historyPage.kinds.${row.kind}`)}
                        </StatusPill>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </ScrollArea>

        {selected ? <DetailPanel event={selected} onClose={() => setSelectedId(null)} /> : null}
      </div>
    </div>
  )
}

function DetailPanel({
  event,
  onClose
}: {
  event: TimelineEvent
  onClose: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <aside
      className="flex w-[22rem] shrink-0 flex-col border-l border-border bg-surface"
      aria-label={t('historyPage.detail.title')}
      data-testid="history-detail"
    >
      <div className="flex items-start gap-2 border-b border-border px-5 py-4">
        <div className="min-w-0 flex-1">
          <StatusPill tone={event.tone === 'neutral' ? 'neutral' : event.tone}>
            {event.tone === 'success'
              ? t('historyPage.ok')
              : event.tone === 'error'
                ? t('historyPage.failed')
                : t(`historyPage.kinds.${event.kind}`)}
          </StatusPill>
          <h2 className="mt-2 text-base font-semibold text-foreground">{event.text}</h2>
          <p className="mt-1 text-xs text-muted">
            {event.client}
            {event.environment ? ` · ${event.environment}` : ''} · {event.item} ·{' '}
            {new Date(event.at).toLocaleString()}
          </p>
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('historyPage.detail.close')}
          onClick={onClose}
        >
          <X />
        </Button>
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <div className="space-y-4 px-5 py-4">
          {event.details.length > 0 ? (
            <dl className="space-y-0">
              {event.details.map((d) => (
                <div
                  key={d.label}
                  className="flex justify-between gap-3 border-t border-border/70 py-2 text-[13px] first:border-t-0"
                >
                  <dt className="text-muted">{d.label}</dt>
                  <dd className="min-w-0 break-words text-right text-foreground">{d.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {event.steps && event.steps.length > 0 ? (
            <div>
              <p className="mb-2 text-xs font-semibold text-muted">
                {t('historyPage.detail.steps')}
              </p>
              <ol className="space-y-1.5">
                {event.steps.map((s, i) => (
                  <li key={`${s.detail}-${i}`} className="flex items-start gap-2 text-[13px]">
                    <span className="mt-0.5 text-emerald-400">✓</span>
                    <span className="min-w-0 flex-1 text-foreground">{s.label}</span>
                    {s.detail ? (
                      <span className="font-mono text-[11px] text-faint">{s.detail}</span>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </div>
      </ScrollArea>
      {event.href ? (
        <div className="border-t border-border px-5 py-3">
          <WorkspaceLink
            to={event.href}
            className={cn(buttonVariants({ variant: 'secondary' }), 'w-full')}
          >
            {t('historyPage.detail.open')}
          </WorkspaceLink>
        </div>
      ) : null}
    </aside>
  )
}

function formatTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}

function groupByDay(
  rows: TimelineEvent[]
): Array<{ dayKey: string; label: string; rows: TimelineEvent[] }> {
  const map = new Map<string, TimelineEvent[]>()
  for (const row of rows) {
    const date = new Date(row.at)
    const dayKey = Number.isNaN(date.getTime())
      ? row.at
      : `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
    map.set(dayKey, [...(map.get(dayKey) ?? []), row])
  }
  return Array.from(map.entries()).map(([dayKey, list]) => ({
    dayKey,
    label: formatDayHeading(list[0]?.at ?? dayKey),
    rows: list
  }))
}
