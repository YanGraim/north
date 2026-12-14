import { InventoryIcon } from '@renderer/components/InventoryIcon'
import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { WorkspaceLink } from '@renderer/components/WorkspaceLink'
import { ConnectionHealthWidget } from '@renderer/features/dashboard/ConnectionHealthWidget'
import { RecentUpdatesWidget } from '@renderer/features/dashboard/RecentUpdatesWidget'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { formatDuration } from '@renderer/lib/format-duration'
import { queryKeys } from '@renderer/lib/query-keys'
import { relativeTime } from '@renderer/lib/relative-time'
import { cn } from '@renderer/lib/utils'
import { useCommandPaletteStore } from '@renderer/stores/command-palette-store'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { openConnectionSession, sessionKindForProtocol } from '@renderer/stores/sessions-store'
import { useUiStore } from '@renderer/stores/ui-store'
import type { Access, Connection, ConnectionHistoryEntry, StatsOverview } from '@shared/types'
import { useQuery } from '@tanstack/react-query'
import { Database, Globe, Plus, Search, Server, UserPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'

const ACTIVITY_LIMIT = 12

function useStatsOverview() {
  return useQuery({
    queryKey: queryKeys.stats.overview,
    queryFn: () => window.north.stats.overview()
  })
}

export function DashboardPage(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const setPaletteOpen = useCommandPaletteStore((s) => s.setOpen)
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const can = usePermissions()
  const { data, isLoading, isError } = useStatsOverview()
  const { data: accesses = [] } = useAccesses()
  const displayName = useUiStore((s) => s.displayName)

  const now = new Date()
  const hour = now.getHours()
  const greeting =
    hour < 12
      ? t('dashboard.goodMorning')
      : hour < 18
        ? t('dashboard.goodAfternoon')
        : t('dashboard.goodEvening')
  // Only the name the user typed in Settings; nothing when it is empty.
  const firstName = displayName.trim().split(/\s+/)[0] ?? ''
  const today = now.toLocaleDateString(i18n.language, {
    weekday: 'long',
    day: 'numeric',
    month: 'long'
  })
  const maxUses = Math.max(1, ...(data?.mostUsed.map((c) => c.accessCount) ?? [1]))

  return (
    <div className="h-full min-h-0 overflow-y-auto" data-testid="dashboard">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-10 pt-12 pb-12">
        <header className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <p className="text-[13px] text-muted first-letter:uppercase">{today}</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-foreground">
              {firstName ? `${greeting}, ${firstName}` : greeting}
            </h1>
            {data ? (
              <p className="mt-2 text-sm text-muted">
                {t('dashboard.summary', {
                  clients: t('dashboard.clientsCount', { count: data.totals.clients }),
                  connections: t('dashboard.connectionsCount', { count: data.totals.connections })
                })}
              </p>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-9 w-72 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-left text-[13px] text-muted transition-colors hover:border-border-strong hover:text-foreground"
              aria-label={t('dashboard.openSearch')}
            >
              <Search className="size-3.5 shrink-0" />
              <span className="flex-1">{t('dashboard.search')}</span>
              <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                ⌘K
              </kbd>
            </button>
            {can.editsSomething ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button type="button" aria-label={t('dashboard.newConnection')}>
                    <Plus />
                    {t('dashboard.new')}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onSelect={() => openDialog({ type: 'connection', mode: 'create' })}
                  >
                    <Server className="size-3.5" />
                    {t('dashboard.kind.server')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      openDialog({ type: 'access', mode: 'create', accessType: 'database' })
                    }
                  >
                    <Database className="size-3.5" />
                    {t('dashboard.kind.database')}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() =>
                      openDialog({ type: 'access', mode: 'create', accessType: 'api' })
                    }
                  >
                    <Globe className="size-3.5" />
                    {t('dashboard.kind.api')}
                  </DropdownMenuItem>
                  {can.createClient ? (
                    <DropdownMenuItem
                      onSelect={() => openDialog({ type: 'client', mode: 'create' })}
                    >
                      <UserPlus className="size-3.5" />
                      {t('dashboard.newClient')}
                    </DropdownMenuItem>
                  ) : null}
                </DropdownMenuContent>
              </DropdownMenu>
            ) : null}
          </div>
        </header>

        {isLoading ? <Skeleton className="h-28 w-full" /> : null}
        {isError ? <p className="text-sm text-muted">{t('dashboard.loadError')}</p> : null}

        {data ? (
          <>
            <section>
              <SectionTitle>{t('dashboard.continue')}</SectionTitle>
              {data.recent.length === 0 ? (
                <p className="text-sm text-muted">{t('dashboard.recentEmpty')}</p>
              ) : (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
                  {data.recent.slice(0, 4).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => openConnection(c)}
                        className="group flex w-full flex-col gap-4 rounded-xl border border-border bg-surface p-4 text-left transition-colors hover:border-border-strong hover:bg-surface-elevated/50"
                      >
                        <span className="flex items-center justify-between">
                          <ConnectionIcon connection={c} />
                          <span className="text-[11px] text-faint">
                            {c.lastConnectedAt
                              ? relativeTime(c.lastConnectedAt, i18n.language)
                              : ''}
                          </span>
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-foreground">
                            {c.name}
                          </span>
                          <span className="mt-0.5 block truncate font-mono text-[11px] text-muted">
                            {c.host}
                          </span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {data.favorites.length > 0 ? (
              <section>
                <SectionTitle>{t('dashboard.favorites')}</SectionTitle>
                <div className="flex flex-wrap gap-2">
                  {data.favorites.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openConnection(c)}
                      className="flex items-center gap-2 rounded-full border border-border bg-surface py-1 pr-3 pl-1 text-[13px] text-foreground transition-colors hover:border-border-strong"
                    >
                      <ConnectionIcon connection={c} small />
                      {c.name}
                    </button>
                  ))}
                </div>
              </section>
            ) : null}

            <div className="grid gap-8 lg:grid-cols-2">
              <section>
                <SectionTitle>{t('dashboard.mostUsed')}</SectionTitle>
                {data.mostUsed.length === 0 ? (
                  <p className="text-sm text-muted">{t('dashboard.mostUsedEmpty')}</p>
                ) : (
                  <ul className="-mr-2 flex max-h-72 flex-col gap-1 overflow-y-auto pr-2">
                    {data.mostUsed.map((c) => (
                      <li key={c.id}>
                        <button
                          type="button"
                          onClick={() => openConnection(c)}
                          className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-surface-elevated/60"
                        >
                          <ConnectionIcon connection={c} small />
                          <span className="min-w-0 flex-1">
                            <span className="flex items-baseline justify-between gap-2">
                              <span className="truncate text-[13px] text-foreground">{c.name}</span>
                              <span className="shrink-0 text-[11px] text-faint tabular-nums">
                                {t('dashboard.accessCount', { count: c.accessCount })}
                              </span>
                            </span>
                            <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-surface-elevated">
                              <span
                                className="block h-full rounded-full bg-accent/70"
                                style={{ width: `${(c.accessCount / maxUses) * 100}%` }}
                              />
                            </span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section>
                <SectionTitle>{t('dashboard.activity')}</SectionTitle>
                {data.activity.length === 0 ? (
                  <p className="text-sm text-muted">{t('dashboard.activityEmpty')}</p>
                ) : (
                  <div className="-ml-2 max-h-72 overflow-y-auto pr-2 pl-2">
                    <ol className="relative flex flex-col border-l border-border pl-4">
                      {data.activity.slice(0, ACTIVITY_LIMIT).map((entry) => (
                        <ActivityRow
                          key={entry.id}
                          entry={entry}
                          overview={data}
                          accesses={accesses}
                        />
                      ))}
                    </ol>
                  </div>
                )}
              </section>
            </div>

            <RecentUpdatesWidget />
            <ConnectionHealthWidget />
          </>
        ) : null}
      </div>
    </div>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <h2 className="mb-3 text-[12px] font-medium tracking-wide text-faint uppercase">{children}</h2>
  )
}

function openConnection(connection: Connection): void {
  void openConnectionSession(connection.id, {
    title: connection.name,
    protocol: connection.protocol,
    sessionKind: sessionKindForProtocol(connection.protocol),
    username: connection.username,
    host: connection.host
  }).catch(() => undefined)
}

function ConnectionIcon({
  connection,
  small = false
}: {
  connection: Connection
  small?: boolean
}): React.JSX.Element {
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center bg-sky-500/15 text-sky-400',
        small ? 'size-6 rounded-full' : 'size-9 rounded-lg'
      )}
    >
      <InventoryIcon
        className={small ? 'size-3.5' : 'size-[18px]'}
        icon={connection.icon}
        protocol={connection.protocol}
      />
    </span>
  )
}

function ActivityRow({
  entry,
  overview,
  accesses
}: {
  entry: ConnectionHistoryEntry
  overview: StatsOverview
  accesses: Access[]
}): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const connection =
    overview.recent.find((c) => c.id === entry.connectionId) ??
    overview.mostUsed.find((c) => c.id === entry.connectionId) ??
    overview.favorites.find((c) => c.id === entry.connectionId)
  const access = entry.accessId ? accesses.find((item) => item.id === entry.accessId) : undefined

  const href = entry.accessId
    ? `/connections?access=${entry.accessId}`
    : `/connections?connection=${entry.connectionId}`
  const name = entry.accessId
    ? (access?.name ?? t('dashboard.kind.database'))
    : (connection?.name ?? t('dashboard.connection'))

  return (
    <li className="relative">
      <span
        aria-hidden
        className={cn(
          'absolute top-3.5 -left-[21px] size-2.5 rounded-full ring-4 ring-background',
          entry.success ? 'bg-emerald-400' : 'bg-red-400'
        )}
      />
      <WorkspaceLink
        to={href}
        className="flex items-center justify-between gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-surface-elevated/60"
      >
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-foreground">
            {name}
            {entry.success ? null : (
              <span className="ml-2 text-xs text-red-400">{t('dashboard.failed')}</span>
            )}
          </span>
        </span>
        <span className="shrink-0 text-[11px] text-faint tabular-nums">
          {relativeTime(entry.connectedAt, i18n.language)}
          {entry.durationMs != null ? ` · ${formatDuration(entry.durationMs)}` : ''}
        </span>
      </WorkspaceLink>
    </li>
  )
}
