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
import { Box, Copy, MoreHorizontal, RefreshCw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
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
  const tone =
    state === 'running'
      ? 'bg-emerald-500'
      : state === 'restarting' || state === 'paused'
        ? 'bg-amber-500'
        : state === 'dead'
          ? 'bg-red-500'
          : 'bg-muted'
  return (
    <span
      className={cn('size-2 shrink-0 rounded-full', tone)}
      role="img"
      aria-label={t(`containers.state.${state}`)}
    />
  )
}

type RowProps = {
  container: ContainerSummary
  stats: ContainerStats | undefined
  busy: boolean
  selected: boolean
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
  onAction,
  onRemove,
  onLogs,
  onLimit
}: RowProps): React.JSX.Element {
  const { t } = useTranslation()
  const running = container.state === 'running'
  return (
    <li
      className={cn(
        'flex items-center gap-3 px-4 py-2.5 text-sm',
        selected && 'bg-surface-elevated'
      )}
      data-testid="container-row"
      data-name={container.name}
      data-state={container.state}
    >
      <StateDot state={container.state} />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className="block max-w-full truncate text-left font-medium hover:underline"
          onClick={onLogs}
        >
          {container.name}
        </button>
        <p className="truncate text-xs text-muted">
          {container.image}
          {container.ports.length ? ` · ${container.ports.join(', ')}` : ''}
        </p>
      </div>
      <span
        className="hidden w-20 shrink-0 whitespace-nowrap text-xs text-muted @xl:block"
        aria-hidden
      >
        {t(`containers.state.${container.state}`)}
      </span>
      <span
        className="hidden w-14 shrink-0 whitespace-nowrap text-right font-mono text-xs @xl:block"
        data-testid="container-cpu"
      >
        {running && stats ? `${stats.cpuPercent.toFixed(1)}%` : '—'}
      </span>
      <span
        className="w-40 shrink-0 whitespace-nowrap text-right font-mono text-xs"
        data-testid="container-memory"
      >
        {running && stats ? formatBytes(stats.memoryUsage) : '—'}
        {container.memoryLimit ? ` / ${formatBytes(container.memoryLimit)}` : ''}
      </span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            disabled={busy}
            aria-label={t('containers.action.actions')}
            data-testid="container-actions"
          >
            {busy ? (
              <RefreshCw className="size-4 animate-spin" />
            ) : (
              <MoreHorizontal className="size-4" />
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

export function ContainersPage(): React.JSX.Element {
  const { t } = useTranslation()
  const engine = useContainerEngine()
  const up = engine.data?.ok === true
  const list = useContainerList(up)
  const stats = useContainerStats(up && (list.data?.groups.length ?? 0) > 0)
  const action = useContainerAction()
  const removeStale = useRemoveStaleContainers()
  const [pending, setPending] = useState<Set<string>>(new Set())
  const [logsFor, setLogsFor] = useState<string | null>(null)
  const [limitFor, setLimitFor] = useState<ContainerSummary | null>(null)
  const [confirm, setConfirm] = useState<Confirm | null>(null)

  const statsById = useMemo(
    () => new Map((stats.data ?? []).map((s) => [s.id, s] as const)),
    [stats.data]
  )
  const all = useMemo(() => list.data?.groups.flatMap((g) => g.containers) ?? [], [list.data])
  const running = all.filter((c) => c.state === 'running').length
  const logsContainer = all.find((c) => c.id === logsFor) ?? null

  const run = (container: ContainerSummary, kind: ContainerAction): void => {
    setPending((prev) => new Set(prev).add(container.id))
    action.mutate(
      { id: container.id, action: kind },
      {
        onSuccess: () => {
          toast.success(t('containers.toast.done', { name: container.name }))
          if (kind === 'remove' && logsFor === container.id) setLogsFor(null)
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
    <ul className="@container divide-y divide-border">
      {containers.map((c) => (
        <ContainerRow
          key={c.id}
          container={c}
          stats={statsById.get(c.id)}
          busy={pending.has(c.id)}
          selected={logsFor === c.id}
          onAction={(kind) => run(c, kind)}
          onRemove={() => setConfirm({ kind: 'remove', container: c })}
          onLogs={() => setLogsFor(c.id)}
          onLimit={() => setLimitFor(c)}
        />
      ))}
    </ul>
  )

  const listError = list.error ? (list.error as { code?: ContainerErrorCode }).code : undefined

  return (
    <section
      className="flex h-full min-h-0 flex-col"
      aria-label={t('containers.title')}
      data-testid="containers-page"
    >
      <header className="flex items-center gap-3 border-b border-border px-6 py-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-semibold">{t('containers.title')}</h1>
          {engine.data?.ok ? (
            <p className="text-xs text-muted" data-testid="containers-engine">
              {t(`containers.engine.${engine.data.engine.kind}`)} {engine.data.engine.version}
              {' · '}
              {t('containers.summary', { running, total: all.length })}
            </p>
          ) : null}
        </div>
        <Button
          variant="ghost"
          onClick={refresh}
          disabled={engine.isFetching || list.isFetching}
          data-testid="containers-refresh"
        >
          <RefreshCw
            className={cn('size-4', (engine.isFetching || list.isFetching) && 'animate-spin')}
          />
          {t('containers.refresh')}
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="min-h-0 flex-1 overflow-auto px-6 py-4">
          {engine.data && !engine.data.ok ? (
            <EngineProblem
              code={engine.data.code}
              os={engine.data.os}
              onRetry={refresh}
              retrying={engine.isFetching}
            />
          ) : list.isError ? (
            <p className="text-sm text-red-500" data-testid="containers-list-error">
              {t(`containers.error.${listError ?? 'UNKNOWN'}`)}
            </p>
          ) : list.data && all.length === 0 ? (
            <div className="mt-16 text-center" data-testid="containers-empty">
              <Box className="mx-auto mb-3 size-8 text-muted" aria-hidden />
              <p className="font-medium">{t('containers.empty')}</p>
              <p className="text-sm text-muted">{t('containers.emptyHint')}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {list.data?.groups.map((group) => (
                <section
                  key={group.project ?? '__standalone'}
                  className="overflow-hidden rounded-xl border border-border bg-surface"
                  data-testid="container-group"
                  data-project={group.project ?? ''}
                >
                  <h2 className="border-b border-border px-4 py-2 text-xs font-medium tracking-wide text-muted uppercase">
                    {group.project ?? t('containers.standalone')}
                    <span className="ml-2 font-normal">{group.containers.length}</span>
                  </h2>
                  {renderRows(group.containers)}
                </section>
              ))}
              {list.data && list.data.stale.length > 0 ? (
                <section
                  className="overflow-hidden rounded-xl border border-dashed border-border bg-surface"
                  data-testid="container-stale"
                >
                  <div className="flex items-center gap-3 border-b border-border px-4 py-2">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-xs font-medium tracking-wide text-muted uppercase">
                        {t('containers.stale')}
                        <span className="ml-2 font-normal">{list.data.stale.length}</span>
                      </h2>
                      <p className="text-xs text-muted">{t('containers.staleHint')}</p>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={removeStale.isPending}
                      onClick={() =>
                        setConfirm({ kind: 'stale', count: list.data?.stale.length ?? 0 })
                      }
                      data-testid="container-stale-remove"
                    >
                      <Trash2 className="size-3.5" />
                      {t('containers.removeAll')}
                    </Button>
                  </div>
                  {renderRows(list.data.stale)}
                </section>
              ) : null}
            </div>
          )}
        </div>
        {logsContainer ? (
          <ContainerLogsPanel container={logsContainer} onClose={() => setLogsFor(null)} />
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
