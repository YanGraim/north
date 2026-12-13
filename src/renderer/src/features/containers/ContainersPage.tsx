import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { Input } from '@renderer/components/ui/input'
import { toast } from '@renderer/components/ui/sonner'
import {
  useContainerAction,
  useContainerEngine,
  useContainerList,
  useContainerMemoryLimit,
  useContainerStats,
  useRemoveStaleContainers
} from '@renderer/hooks/use-containers'
import { cn } from '@renderer/lib/utils'
import type {
  ContainerAction,
  ContainerErrorCode,
  ContainerHostOs,
  ContainerStats,
  ContainerSummary
} from '@shared/types'
import { MAX_MEMORY_LIMIT, MIN_MEMORY_LIMIT } from '@shared/types'
import { Box, Copy, MoreHorizontal, RefreshCw, Search, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ContainerLogsPanel } from './ContainerLogsPanel'
import { engineGuide, formatBytes } from './container-format'

const MIB = 1024 * 1024

function EngineProblem({
  code,
  os,
  onRetry,
  retrying
}: {
  code: ContainerErrorCode
  os: ContainerHostOs
  onRetry: () => void
  retrying: boolean
}): React.JSX.Element {
  const { t } = useTranslation()
  const guide = engineGuide(code, os)
  return (
    <div
      className="mx-auto mt-16 flex max-w-lg flex-col items-center gap-4 rounded-xl border border-border bg-surface p-8 text-center"
      data-testid="containers-engine-problem"
      data-code={code}
    >
      <Box className="size-8 text-muted" aria-hidden />
      <h2 className="text-base font-semibold">{t(`containers.error.${code}`)}</h2>
      {guide ? (
        <div className="flex w-full flex-col gap-2 text-sm text-muted">
          <p>{t(`containers.guide.${guide.textKey}`)}</p>
          {guide.command ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-left">
              <code className="min-w-0 flex-1 truncate font-mono text-xs text-foreground">
                {guide.command}
              </code>
              <Button
                variant="ghost"
                size="icon"
                aria-label={t('containers.guide.copy')}
                onClick={() => void navigator.clipboard.writeText(guide.command ?? '')}
              >
                <Copy className="size-4" />
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
      <Button onClick={onRetry} disabled={retrying} data-testid="containers-recheck">
        <RefreshCw className={cn('size-4', retrying && 'animate-spin')} />
        {t('containers.recheck')}
      </Button>
    </div>
  )
}

function StateDot({ state }: { state: ContainerSummary['state'] }): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <span
      className={cn('size-2 shrink-0 rounded-full', stateTone(state).dot)}
      role="img"
      aria-label={t(`containers.state.${state}`)}
    />
  )
}

function stateTone(state: ContainerSummary['state']): { dot: string; text: string } {
  if (state === 'running') return { dot: 'bg-emerald-400', text: 'text-emerald-400' }
  if (state === 'restarting' || state === 'paused')
    return { dot: 'bg-amber-400', text: 'text-amber-400' }
  if (state === 'dead') return { dot: 'bg-red-500', text: 'text-red-400' }
  return { dot: 'bg-[#3a4558]', text: 'text-muted' }
}

type RowProps = {
  container: ContainerSummary
  stats: ContainerStats | undefined
  busy: boolean
  selected: boolean
  onSelect: () => void
  onAction: (action: ContainerAction) => void
  onRemove: () => void
  onLogs: () => void
  onLimit: () => void
}

function ContainerRow({
  container,
  stats,
  busy,
  selected,
  onSelect,
  onAction,
  onRemove,
  onLogs,
  onLimit
}: RowProps): React.JSX.Element {
  const { t } = useTranslation()
  const running = container.state === 'running'
  const port = container.ports[0]?.split('→')[0]
  return (
    <li
      className={cn(
        'group grid grid-cols-[8px_minmax(0,1fr)_auto_28px] items-center gap-2.5 rounded-lg py-2 pr-1 pl-3',
        selected
          ? 'bg-surface-elevated shadow-[inset_2px_0_0_var(--color-accent)]'
          : 'hover:bg-surface-elevated/50'
      )}
      data-testid="container-row"
      data-name={container.name}
      data-state={container.state}
    >
      <StateDot state={container.state} />
      <button type="button" className="min-w-0 text-left" onClick={onSelect}>
        <span
          className={cn(
            'block truncate text-[13px] font-medium',
            running ? 'text-foreground' : 'text-muted'
          )}
        >
          {container.service ?? container.name}
          {port ? (
            <span className="ml-1.5 font-mono text-[11px] font-normal text-muted">:{port}</span>
          ) : null}
        </span>
        <span className="block truncate font-mono text-[11px] text-muted">{container.image}</span>
      </button>
      <span className="flex flex-col items-end whitespace-nowrap font-mono text-[11px] tabular-nums">
        <span data-testid="container-memory" className={running ? 'text-foreground' : 'text-muted'}>
          {running && stats ? formatBytes(stats.memoryUsage) : '—'}
          {container.memoryLimit ? ` / ${formatBytes(container.memoryLimit)}` : ''}
        </span>
        <span data-testid="container-cpu" className="text-muted">
          {running && stats
            ? `${stats.cpuPercent.toFixed(1)}%`
            : t(`containers.state.${container.state}`)}
        </span>
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            disabled={busy}
            aria-label={t('containers.action.actions')}
            data-testid="container-actions"
          >
            {busy ? (
              <RefreshCw className="size-3.5 animate-spin" />
            ) : (
              <MoreHorizontal className="size-3.5" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {running ? (
            <>
              <DropdownMenuItem onSelect={() => onAction('stop')}>
                {t('containers.action.stop')}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => onAction('restart')}>
                {t('containers.action.restart')}
              </DropdownMenuItem>
            </>
          ) : (
            <DropdownMenuItem onSelect={() => onAction('start')}>
              {t('containers.action.start')}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={onLogs}>{t('containers.action.logs')}</DropdownMenuItem>
          <DropdownMenuItem onSelect={onLimit}>{t('containers.action.limit')}</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem disabled={running} onSelect={onRemove} className="text-red-500">
            {t('containers.action.remove')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

/** Samples kept per container: 40 × 3 s ≈ the last 2 minutes. */
const HISTORY = 40

function Sparkline({
  values,
  max,
  color
}: {
  values: number[]
  max: number
  color: string
}): React.JSX.Element {
  const { t } = useTranslation()
  const top = Math.max(max, ...values, 1e-9)
  const points =
    values.length < 2
      ? ''
      : values
          .map(
            (v, i) =>
              `${((i / (HISTORY - 1)) * 200).toFixed(1)},${(46 - (v / top) * 42).toFixed(1)}`
          )
          .join(' ')
  const offset = ((HISTORY - values.length) / (HISTORY - 1)) * 200
  return (
    <svg
      viewBox="0 0 200 48"
      className="h-12 w-full"
      role="img"
      aria-label={t('containers.detail.chart')}
    >
      <line x1="0" y1="47" x2="200" y2="47" stroke="var(--color-border)" />
      {points ? (
        <g transform={`translate(${offset.toFixed(1)} 0)`}>
          <polyline
            points={points}
            fill="none"
            stroke={color}
            strokeWidth="2"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </g>
      ) : null}
    </svg>
  )
}

function MetricCard({
  label,
  value,
  foot,
  values,
  max,
  color
}: {
  label: string
  value: string
  foot: string
  values: number[]
  max: number
  color: string
}): React.JSX.Element {
  const { t } = useTranslation()
  return (
    <section className="rounded-xl border border-border bg-surface p-4">
      <div className="flex text-xs text-muted">
        <span>{label}</span>
        <span className="ml-auto">{t('containers.detail.window')}</span>
      </div>
      <div className="mt-1 mb-2 text-[22px] font-semibold tabular-nums">{value}</div>
      <Sparkline values={values} max={max} color={color} />
      <div className="mt-1.5 text-xs text-muted">{foot}</div>
    </section>
  )
}

type DetailTab = 'usage' | 'logs'

function ContainerDetail({
  container,
  stats,
  history,
  busy,
  tab,
  onTab,
  onAction,
  onLimit,
  onRemove
}: {
  container: ContainerSummary
  stats: ContainerStats | undefined
  history: { cpu: number[]; mem: number[] }
  busy: boolean
  tab: DetailTab
  onTab: (tab: DetailTab) => void
  onAction: (action: ContainerAction) => void
  onLimit: () => void
  onRemove: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const running = container.state === 'running'
  const tone = stateTone(container.state)
  const limit = container.memoryLimit
  const memPeak = Math.max(0, ...history.mem)
  const cpuPeak = Math.max(0, ...history.cpu)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 px-7 py-5" data-testid="container-detail">
      <header className="flex flex-wrap items-center gap-3">
        <div className="min-w-60 flex-1">
          <div className="flex items-center gap-3">
            <h2 className="truncate text-[22px] font-semibold">{container.name}</h2>
            <span className={cn('inline-flex items-center gap-1.5 text-xs', tone.text)}>
              <span className={cn('size-1.5 rounded-full', tone.dot)} />
              {t(`containers.state.${container.state}`)}
            </span>
          </div>
          <p className="mt-1 truncate font-mono text-xs text-muted">
            {[container.image, container.project, ...container.ports].filter(Boolean).join(' · ')}
          </p>
        </div>
        {running ? (
          <>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => onAction('restart')}>
              {t('containers.action.restart')}
            </Button>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => onAction('stop')}>
              {t('containers.action.stop')}
            </Button>
          </>
        ) : (
          <>
            <Button
              variant="ghost"
              size="sm"
              className="text-red-400"
              disabled={busy}
              onClick={onRemove}
            >
              {t('containers.action.remove')}
            </Button>
            <Button size="sm" disabled={busy} onClick={() => onAction('start')}>
              {t('containers.action.start')}
            </Button>
          </>
        )}
      </header>
      <div role="tablist" className="flex gap-5 border-b border-border">
        {(['usage', 'logs'] as const).map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => onTab(id)}
            className={cn(
              '-mb-px border-b-2 pb-2.5 text-[13px]',
              tab === id
                ? 'border-accent font-semibold text-foreground'
                : 'border-transparent text-muted hover:text-foreground'
            )}
          >
            {t(`containers.detail.tab.${id}`)}
          </button>
        ))}
      </div>
      {tab === 'logs' ? (
        <ContainerLogsPanel container={container} onClose={() => onTab('usage')} />
      ) : running ? (
        <div className="flex flex-col gap-3.5 overflow-auto">
          <div className="grid gap-3.5 @container [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            <MetricCard
              label={t('containers.detail.memory')}
              value={stats ? formatBytes(stats.memoryUsage) : '—'}
              foot={[
                limit
                  ? t('containers.detail.limit', { value: formatBytes(limit) })
                  : t('containers.detail.noLimit'),
                t('containers.detail.peak', { value: formatBytes(memPeak) })
              ].join(' · ')}
              values={history.mem}
              max={0}
              color="var(--color-accent)"
            />
            <MetricCard
              label={t('containers.detail.cpu')}
              value={stats ? `${stats.cpuPercent.toFixed(1)}%` : '—'}
              foot={t('containers.detail.peak', { value: `${cpuPeak.toFixed(1)}%` })}
              values={history.cpu}
              max={5}
              color="#fdba74"
            />
          </div>
          <section className="flex items-center gap-3 rounded-xl border border-border bg-surface p-4">
            <div className="min-w-0 flex-1">
              <h3 className="text-[13px] font-semibold text-muted">
                {t('containers.detail.limitTitle')}
              </h3>
              <p className="mt-1 text-sm text-muted">{t('containers.detail.limitHint')}</p>
            </div>
            <span className="font-mono text-sm">
              {container.memoryLimit
                ? formatBytes(container.memoryLimit)
                : t('containers.detail.noLimit')}
            </span>
            <Button variant="outline" size="sm" onClick={onLimit}>
              {t('containers.detail.change')}
            </Button>
          </section>
        </div>
      ) : (
        <div className="mt-10 flex flex-col items-center gap-3 text-center text-sm text-muted">
          <Box className="size-8" aria-hidden />
          <p>{t('containers.detail.stopped')}</p>
          <Button size="sm" disabled={busy} onClick={() => onAction('start')}>
            {t('containers.action.start')}
          </Button>
        </div>
      )}
    </div>
  )
}

function MemoryLimitDialog({
  container,
  onClose
}: {
  container: ContainerSummary | null
  onClose: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const setLimit = useContainerMemoryLimit()
  const [value, setValue] = useState('')
  const mib = Number(value)
  const bytes = Math.round(mib * MIB)
  const valid = Number.isFinite(mib) && bytes >= MIN_MEMORY_LIMIT && bytes <= MAX_MEMORY_LIMIT
  return (
    <Dialog
      open={container !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
        setValue(container?.memoryLimit ? String(Math.round(container.memoryLimit / MIB)) : '')
      }}
    >
      <DialogContent data-testid="container-limit-dialog">
        <DialogHeader>
          <DialogTitle>{t('containers.limit.title', { name: container?.name ?? '' })}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            if (!container || !valid) return
            setLimit.mutate({ id: container.id, bytes }, { onSuccess: onClose })
          }}
        >
          <label className="text-sm" htmlFor="container-limit-input">
            {t('containers.limit.label')}
          </label>
          <Input
            id="container-limit-input"
            inputMode="numeric"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            data-testid="container-limit-input"
            autoFocus
          />
          {value && !valid ? (
            <p className="text-xs text-red-500">{t('containers.limit.invalid')}</p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('containers.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={!valid || setLimit.isPending}
              data-testid="container-limit-save"
            >
              {t('containers.limit.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

type Confirm = { kind: 'remove'; container: ContainerSummary } | { kind: 'stale'; count: number }

type Filter = 'all' | 'running' | 'stopped'

export function ContainersPage(): React.JSX.Element {
  const { t } = useTranslation()
  const engine = useContainerEngine()
  const up = engine.data?.ok === true
  const list = useContainerList(up)
  const stats = useContainerStats(up && (list.data?.groups.length ?? 0) > 0)
  const action = useContainerAction()
  const removeStale = useRemoveStaleContainers()
  const [pending, setPending] = useState<Set<string>>(new Set())
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<DetailTab>('usage')
  const [limitFor, setLimitFor] = useState<ContainerSummary | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const history = useRef(new Map<string, { cpu: number[]; mem: number[] }>())
  const [, setTick] = useState(0)

  const statsById = useMemo(
    () => new Map((stats.data ?? []).map((s) => [s.id, s] as const)),
    [stats.data]
  )
  useEffect(() => {
    for (const s of stats.data ?? []) {
      const h = history.current.get(s.id) ?? { cpu: [], mem: [] }
      h.cpu = [...h.cpu, s.cpuPercent].slice(-HISTORY)
      h.mem = [...h.mem, s.memoryUsage].slice(-HISTORY)
      history.current.set(s.id, h)
    }
    setTick((n) => n + 1)
  }, [stats.data, stats.dataUpdatedAt])

  const all = useMemo(
    () => [...(list.data?.groups.flatMap((g) => g.containers) ?? []), ...(list.data?.stale ?? [])],
    [list.data]
  )
  const grouped = list.data?.groups.flatMap((g) => g.containers) ?? []
  const running = grouped.filter((c) => c.state === 'running').length
  const selected =
    all.find((c) => c.id === selectedId) ??
    grouped.find((c) => c.state === 'running') ??
    grouped[0] ??
    null

  const visible = (c: ContainerSummary): boolean => {
    if (filter === 'running' && c.state !== 'running') return false
    if (filter === 'stopped' && c.state === 'running') return false
    const q = query.trim().toLowerCase()
    return !q || `${c.name} ${c.image} ${c.project ?? ''}`.toLowerCase().includes(q)
  }
  const sortRunningFirst = (items: ContainerSummary[]): ContainerSummary[] =>
    [...items].sort((a, b) => Number(b.state === 'running') - Number(a.state === 'running'))

  const run = (container: ContainerSummary, kind: ContainerAction): void => {
    setPending((prev) => new Set(prev).add(container.id))
    action.mutate(
      { id: container.id, action: kind },
      {
        onSuccess: () => {
          toast.success(t(`containers.toast.${kind}`, { name: container.name }))
          if (kind === 'remove' && selectedId === container.id) setSelectedId(null)
        },
        onSettled: () =>
          setPending((prev) => {
            const next = new Set(prev)
            next.delete(container.id)
            return next
          })
      }
    )
  }

  const refresh = (): void => {
    void engine.refetch()
    if (up) void list.refetch()
  }

  const renderRows = (containers: ContainerSummary[]): React.JSX.Element => (
    <ul className="flex flex-col gap-0.5">
      {sortRunningFirst(containers.filter(visible)).map((c) => (
        <ContainerRow
          key={c.id}
          container={c}
          stats={statsById.get(c.id)}
          busy={pending.has(c.id)}
          selected={selected?.id === c.id}
          onSelect={() => {
            setSelectedId(c.id)
            setTab('usage')
          }}
          onAction={(kind) => run(c, kind)}
          onRemove={() => setConfirm({ kind: 'remove', container: c })}
          onLogs={() => {
            setSelectedId(c.id)
            setTab('logs')
          }}
          onLimit={() => setLimitFor(c)}
        />
      ))}
    </ul>
  )

  const groupMemory = (items: ContainerSummary[]): number =>
    items.reduce((sum, c) => sum + (statsById.get(c.id)?.memoryUsage ?? 0), 0)

  const listError = list.error ? (list.error as { code?: ContainerErrorCode }).code : undefined
  const fetching = engine.isFetching || list.isFetching

  return (
    <section
      className="flex h-full min-h-0"
      aria-label={t('containers.title')}
      data-testid="containers-page"
    >
      <aside className="flex w-[360px] shrink-0 flex-col border-r border-border bg-surface/60">
        <div className="flex flex-col gap-3 border-b border-border p-4">
          <div className="flex items-baseline gap-2">
            <h1 className="text-lg font-semibold">{t('containers.title')}</h1>
            {up ? (
              <span className="text-xs text-muted">
                {t('containers.summaryOf', { running, total: grouped.length })}
              </span>
            ) : null}
            <Button
              variant="ghost"
              size="icon"
              className="ml-auto size-7"
              aria-label={t('containers.refresh')}
              onClick={refresh}
              disabled={fetching}
              data-testid="containers-refresh"
            >
              <RefreshCw className={cn('size-3.5', fetching && 'animate-spin')} />
            </Button>
          </div>
          {engine.data?.ok ? (
            <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs">
              <strong className="font-semibold" data-testid="containers-engine">
                {t(`containers.engine.${engine.data.engine.kind}`)} {engine.data.engine.version}
              </strong>
              <span className="ml-auto inline-flex items-center gap-1.5 text-emerald-400">
                <span className="size-1.5 rounded-full bg-emerald-400" />
                {t('containers.engineActive')}
              </span>
            </div>
          ) : null}
          {up && all.length > 0 ? (
            <>
              <fieldset
                aria-label={t('containers.filterPlaceholder')}
                className="m-0 flex min-w-0 gap-0.5 rounded-lg border border-border bg-background p-0.5"
              >
                {(['all', 'running', 'stopped'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={filter === id}
                    onClick={() => setFilter(id)}
                    className={cn(
                      'h-7 flex-1 rounded-md text-xs',
                      filter === id
                        ? 'bg-surface-elevated text-foreground'
                        : 'text-muted hover:text-foreground'
                    )}
                  >
                    {t(`containers.filter.${id}`)}
                    <span className="ml-1 text-muted">
                      {id === 'all'
                        ? grouped.length
                        : id === 'running'
                          ? running
                          : grouped.length - running}
                    </span>
                  </button>
                ))}
              </fieldset>
              <label className="flex h-8 items-center gap-2 rounded-lg border border-border bg-background px-2.5 text-muted">
                <Search className="size-3.5" aria-hidden />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t('containers.filterPlaceholder')}
                  aria-label={t('containers.filterPlaceholder')}
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none"
                />
              </label>
            </>
          ) : null}
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-3">
          {list.data?.groups.map((group) =>
            group.containers.some(visible) ? (
              <section
                key={group.project ?? '__standalone'}
                data-testid="container-group"
                data-project={group.project ?? ''}
              >
                <h2 className="flex items-center gap-2 px-3 pt-3.5 pb-1.5 text-[11px] font-semibold text-muted">
                  <span className="flex-1 truncate">
                    {group.project ?? t('containers.standalone')}
                  </span>
                  <span className="font-normal">
                    {t('containers.groupRunning', {
                      running: group.containers.filter((c) => c.state === 'running').length,
                      total: group.containers.length
                    })}
                    {groupMemory(group.containers)
                      ? ` · ${formatBytes(groupMemory(group.containers))}`
                      : ''}
                  </span>
                </h2>
                {renderRows(group.containers)}
              </section>
            ) : null
          )}
          {list.data && list.data.stale.length > 0 && filter !== 'running' ? (
            <section data-testid="container-stale">
              <h2 className="flex items-center gap-2 px-3 pt-3.5 pb-1.5 text-[11px] font-semibold text-muted">
                <span className="flex-1 truncate" title={t('containers.staleHint')}>
                  {t('containers.stale')} · {list.data.stale.length}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-2 text-[11px]"
                  disabled={removeStale.isPending}
                  onClick={() => setConfirm({ kind: 'stale', count: list.data?.stale.length ?? 0 })}
                  data-testid="container-stale-remove"
                >
                  <Trash2 className="size-3" />
                  {t('containers.removeAll')}
                </Button>
              </h2>
              {renderRows(list.data.stale)}
            </section>
          ) : null}
        </div>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {engine.data && !engine.data.ok ? (
          <EngineProblem
            code={engine.data.code}
            os={engine.data.os}
            onRetry={refresh}
            retrying={engine.isFetching}
          />
        ) : list.isError ? (
          <p className="p-6 text-sm text-red-500" data-testid="containers-list-error">
            {t(`containers.error.${listError ?? 'UNKNOWN'}`)}
          </p>
        ) : list.data && all.length === 0 ? (
          <div className="mt-16 text-center" data-testid="containers-empty">
            <Box className="mx-auto mb-3 size-8 text-muted" aria-hidden />
            <p className="font-medium">{t('containers.empty')}</p>
            <p className="text-sm text-muted">{t('containers.emptyHint')}</p>
          </div>
        ) : selected ? (
          <ContainerDetail
            key={selected.id}
            container={selected}
            stats={statsById.get(selected.id)}
            history={{ ...(history.current.get(selected.id) ?? { cpu: [], mem: [] }) }}
            busy={pending.has(selected.id)}
            tab={tab}
            onTab={setTab}
            onAction={(kind) => run(selected, kind)}
            onLimit={() => setLimitFor(selected)}
            onRemove={() => setConfirm({ kind: 'remove', container: selected })}
          />
        ) : null}
      </div>

      <MemoryLimitDialog container={limitFor} onClose={() => setLimitFor(null)} />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent data-testid="container-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === 'remove'
                ? t('containers.confirmRemove.title', { name: confirm.container.name })
                : t('containers.confirmStale.title', {
                    count: confirm?.kind === 'stale' ? confirm.count : 0
                  })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === 'remove'
                ? t('containers.confirmRemove.body')
                : t('containers.confirmStale.body')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('containers.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              data-testid="container-confirm-ok"
              onClick={() => {
                if (confirm?.kind === 'remove') run(confirm.container, 'remove')
                else removeStale.mutate()
                setConfirm(null)
              }}
            >
              {t('containers.action.remove')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}
