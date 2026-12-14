import { InventoryIcon } from '@renderer/components/InventoryIcon'
import { PageHeader } from '@renderer/components/PageHeader'
import { StatusPill } from '@renderer/components/StatusPill'
import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { WorkspaceLink } from '@renderer/components/WorkspaceLink'
import { ConnectionHealthWidget } from '@renderer/features/dashboard/ConnectionHealthWidget'
import { RecentUpdatesWidget } from '@renderer/features/dashboard/RecentUpdatesWidget'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { useWorkspaceNavigate } from '@renderer/hooks/use-workspaces'
import { formatRelativeDate } from '@renderer/lib/connection-ui'
import { formatDuration } from '@renderer/lib/format-duration'
import { queryKeys } from '@renderer/lib/query-keys'
import { useCommandPaletteStore } from '@renderer/stores/command-palette-store'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { openConnectionSession, sessionKindForProtocol } from '@renderer/stores/sessions-store'
import type { Access, Connection, ConnectionHistoryEntry, StatsOverview } from '@shared/types'
import { useQuery } from '@tanstack/react-query'
import {
  Clock3,
  Database,
  Globe,
  LayoutDashboard,
  Plus,
  Search,
  Server,
  Star,
  UserPlus,
  Zap
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

const ACTIVITY_LIMIT = 12

function useStatsOverview() {
  return useQuery({
    queryKey: queryKeys.stats.overview,
    queryFn: () => window.north.stats.overview()
  })
}

export function DashboardPage(): React.JSX.Element {
  const { t } = useTranslation()
  const navigate = useWorkspaceNavigate()
  const setPaletteOpen = useCommandPaletteStore((s) => s.setOpen)
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const can = usePermissions()
  const { data, isLoading, isError } = useStatsOverview()
  const { data: accesses = [] } = useAccesses()

  const hour = new Date().getHours()
  const greeting =
    hour < 12
      ? t('dashboard.goodMorning')
      : hour < 18
        ? t('dashboard.goodAfternoon')
        : t('dashboard.goodEvening')

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        title={greeting}
        subtitle={t('dashboard.subtitle')}
        actions={
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-9 min-w-64 items-center gap-2 rounded-md border border-border bg-surface px-3 text-left text-[13px] text-muted transition-colors hover:bg-surface-elevated hover:text-foreground"
            aria-label={t('dashboard.openSearch')}
          >
            <Search className="size-3.5 shrink-0" />
            <span className="flex-1">{t('dashboard.search')}</span>
            <kbd className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
              ⌘K
            </kbd>
          </button>
        }
      />

      <div className="min-h-0 flex-1 overflow-y-auto px-8 py-6">
        {isLoading ? (
          <div className="grid gap-3 sm:grid-cols-3">
            {['a', 'b', 'c'].map((id) => (
              <Skeleton key={id} className="h-16 w-full" />
            ))}
          </div>
        ) : null}

        {isError ? <p className="text-sm text-muted">{t('dashboard.loadError')}</p> : null}

        {data ? (
          <div className="flex min-h-full flex-col gap-5">
            <div className="flex shrink-0 flex-wrap items-center gap-4">
              <div className="grid min-w-[24rem] flex-1 grid-cols-3 gap-4">
                <StatChip
                  label={t('dashboard.totals.clients')}
                  value={data.totals.clients}
                  to="/connections"
                />
                <StatChip
                  label={t('dashboard.totals.connections')}
                  value={data.totals.connections}
                  to="/connections"
                />
                <StatChip
                  label={t('dashboard.totals.favorites')}
                  value={data.totals.favorites}
                  to="/favorites"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                {can.editsSomething ? (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button type="button" size="sm">
                        <Plus className="size-3.5" />
                        {t('dashboard.newConnection')}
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
                    </DropdownMenuContent>
                  </DropdownMenu>
                ) : null}
                {can.createClient ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => openDialog({ type: 'client', mode: 'create' })}
                  >
                    <UserPlus className="size-3.5" />
                    {t('dashboard.newClient')}
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => navigate('/connections')}
                >
                  {t('dashboard.viewConnections')}
                </Button>
              </div>
            </div>

            <div className="grid shrink-0 auto-rows-[16rem] gap-4 lg:grid-cols-2">
              <Widget
                title={t('dashboard.favorites')}
                icon={Star}
                empty={t('dashboard.favoritesEmpty')}
              >
                {data.favorites.map((c) => (
                  <ConnectionRow key={c.id} connection={c} />
                ))}
              </Widget>

              <Widget
                title={t('dashboard.recent')}
                icon={Clock3}
                empty={t('dashboard.recentEmpty')}
              >
                {data.recent.map((c) => (
                  <ConnectionRow key={c.id} connection={c} />
                ))}
              </Widget>

              <Widget
                title={t('dashboard.mostUsed')}
                icon={Zap}
                empty={t('dashboard.mostUsedEmpty')}
              >
                {data.mostUsed.map((c) => (
                  <ConnectionRow
                    key={c.id}
                    connection={c}
                    meta={t('dashboard.accessCount', { count: c.accessCount })}
                  />
                ))}
              </Widget>

              <Widget
                title={t('dashboard.activity')}
                icon={LayoutDashboard}
                empty={t('dashboard.activityEmpty')}
              >
                {data.activity.slice(0, ACTIVITY_LIMIT).map((entry) => (
                  <ActivityRow key={entry.id} entry={entry} overview={data} accesses={accesses} />
                ))}
              </Widget>
            </div>

            <RecentUpdatesWidget />
            <ConnectionHealthWidget />
          </div>
        ) : null}
      </div>
    </div>
  )
}

function StatChip({
  label,
  value,
  to
}: {
  label: string
  value: number
  to: string
}): React.JSX.Element {
  return (
    <WorkspaceLink
      to={to}
      className="rounded-xl border border-border bg-surface px-4 py-3 transition-colors hover:bg-surface-elevated"
    >
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
    </WorkspaceLink>
  )
}

function Widget({
  title,
  icon: Icon,
  empty,
  children
}: {
  title: string
  icon: typeof Star
  empty: string
  children: React.ReactNode
}): React.JSX.Element {
  const items = Array.isArray(children) ? children.filter(Boolean) : [children]
  const hasItems = items.some(Boolean)

  return (
    <section className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-surface">
      <header className="flex shrink-0 items-center gap-2 border-b border-border px-4 py-2.5">
        <Icon className="size-3.5 text-muted" />
        <h2 className="text-[13px] font-semibold text-foreground">{title}</h2>
      </header>
      <ScrollArea className="min-h-0 flex-1">
        <ul className="divide-y divide-border">
          {hasItems ? children : <li className="px-4 py-4 text-[13px] text-muted">{empty}</li>}
        </ul>
      </ScrollArea>
    </section>
  )
}

function ConnectionRow({
  connection,
  meta
}: {
  connection: Connection
  meta?: string
}): React.JSX.Element {
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-surface-elevated/60"
        onClick={() =>
          void openConnectionSession(connection.id, {
            title: connection.name,
            protocol: connection.protocol,
            sessionKind: sessionKindForProtocol(connection.protocol),
            username: connection.username,
            host: connection.host
          }).catch(() => undefined)
        }
      >
        <InventoryIcon
          className="size-3.5 text-muted"
          icon={connection.icon}
          protocol={connection.protocol}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm text-foreground">{connection.name}</p>
          <p className="truncate font-mono text-[11px] text-muted">
            {connection.host}:{connection.port}
            {meta ? ` · ${meta}` : ''}
          </p>
        </div>
        <Badge variant="outline" className="uppercase">
          {connection.protocol}
        </Badge>
      </button>
    </li>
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
  const { t } = useTranslation()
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
    <li>
      <WorkspaceLink
        to={href}
        className="flex items-center justify-between gap-2 px-4 py-2 transition-colors hover:bg-surface-elevated/60"
      >
        <div className="min-w-0">
          <p className="truncate text-sm text-foreground">{name}</p>
          <p className="font-mono text-[11px] text-muted">
            {formatRelativeDate(entry.connectedAt)}
            {entry.durationMs != null ? ` · ${formatDuration(entry.durationMs)}` : ''}
          </p>
        </div>
        <StatusPill tone={entry.success ? 'success' : 'error'}>
          {entry.success ? t('dashboard.ok') : t('dashboard.failed')}
        </StatusPill>
      </WorkspaceLink>
    </li>
  )
}
