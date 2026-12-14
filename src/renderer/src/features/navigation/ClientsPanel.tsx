import { Skeleton } from '@renderer/components/ui/skeleton'
import { WorkspaceLink } from '@renderer/components/WorkspaceLink'
import { itemId } from '@renderer/features/connections/inventory-items'
import { openInventoryItem } from '@renderer/features/connections/open-inventory-item'
import { type ClientUsage, clientsInUse } from '@renderer/features/navigation/client-usage'
import { countItemsByGroup } from '@renderer/features/navigation/count-items-by-group'
import { TreeNodeContextMenu } from '@renderer/features/navigation/TreeNodeContextMenu'
import { useFavoriteItems } from '@renderer/features/navigation/use-favorite-items'
import { WorkspaceSwitcher } from '@renderer/features/workspaces/WorkspaceSwitcher'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { useConnectionMonitors } from '@renderer/hooks/use-connection-health'
import { useConnections } from '@renderer/hooks/use-connections'
import { useOrgLookup } from '@renderer/hooks/use-org-lookup'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { useVpnProfiles, useVpnStates } from '@renderer/hooks/use-vpn'
import { environmentStatusColor } from '@renderer/lib/environment-color'
import { initials } from '@renderer/lib/initials'
import { isApplePlatform } from '@renderer/lib/platform'
import { elapsed } from '@renderer/lib/relative-time'
import { shortcutDisplayLabel } from '@renderer/lib/shortcuts'
import { cn } from '@renderer/lib/utils'
import { useCommandPaletteStore } from '@renderer/stores/command-palette-store'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { useSessionsStore, WORKSPACE_TAB_ID } from '@renderer/stores/sessions-store'
import { useUiStore } from '@renderer/stores/ui-store'
import type { Client } from '@shared/types'
import { Plus, Search } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useMatch } from 'react-router-dom'

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'

function SectionTitle({
  children,
  to,
  action
}: {
  children: string
  to?: string
  action?: React.ReactNode
}): React.JSX.Element {
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  return (
    <div className="flex h-5 items-center justify-between px-4 text-[11px] font-semibold text-faint">
      {to ? (
        <WorkspaceLink
          to={to}
          onClick={() => setActiveTab(WORKSPACE_TAB_ID)}
          className={cn('rounded hover:text-foreground', FOCUS)}
        >
          {children}
        </WorkspaceLink>
      ) : (
        <span>{children}</span>
      )}
      {action}
    </div>
  )
}

/** Favorites, one click (or ⌘1…⌘9) away from connecting. */
function Shortcuts(): React.JSX.Element {
  const { t } = useTranslation()
  const items = useFavoriteItems()
  const { resolveGroup } = useOrgLookup()
  const mod = isApplePlatform() ? '⌘' : 'Ctrl+'
  return (
    <section className="mt-3.5" aria-label={t('clientsPanel.shortcuts')}>
      <SectionTitle to="/favorites">{t('clientsPanel.shortcuts')}</SectionTitle>
      {items.length === 0 ? (
        <p className="px-4 pt-1.5 text-[12px] leading-snug text-faint">
          {t('clientsPanel.noShortcuts')}
        </p>
      ) : (
        <ul className="mt-1.5">
          {items.map((item, index) => {
            const source = item.kind === 'connection' ? item.connection : item.access
            const org = resolveGroup(source.groupId)
            const color = org.environment
              ? environmentStatusColor(org.environment.name, org.environment.color)
              : undefined
            return (
              <li key={itemId(item)} className="px-2">
                <button
                  type="button"
                  title={`${source.name} · ${org.client?.name ?? ''} · ${org.environment?.name ?? ''}`}
                  onClick={() => void openInventoryItem(item, t('inventory.openError'))}
                  className={cn(
                    'flex h-[30px] w-full items-center gap-2.5 rounded-lg px-2 text-left text-[13px] text-foreground/85 transition-colors hover:bg-surface-elevated/60 hover:text-foreground',
                    FOCUS
                  )}
                >
                  <span
                    aria-hidden
                    className="h-3.5 w-[3px] shrink-0 rounded-sm bg-border-strong"
                    style={{ backgroundColor: color }}
                  />
                  <span className="min-w-0 flex-1 truncate">{source.name}</span>
                  <span className="max-w-20 shrink-0 truncate text-[11px] text-faint">
                    {org.client?.name}
                  </span>
                  <kbd className="shrink-0 rounded border border-border px-1 font-sans text-[10px] text-faint">
                    {mod}
                    {index + 1}
                  </kbd>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function ClientRow({
  client,
  count,
  usage
}: {
  client: Client
  count: number
  usage?: ClientUsage
}): React.JSX.Element {
  const { t } = useTranslation()
  const active = useMatch('/w/:workspaceId/clients/:clientId')?.params.clientId === client.id
  const onWorkspace = useSessionsStore((s) => s.activeTabId === WORKSPACE_TAB_ID)
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  return (
    <TreeNodeContextMenu kind="client" client={client}>
      <div className="px-2">
        <WorkspaceLink
          to={`/clients/${client.id}`}
          data-testid={`client-row-${client.id}`}
          aria-current={active && onWorkspace ? 'page' : undefined}
          onClick={() => setActiveTab(WORKSPACE_TAB_ID)}
          className={cn(
            'flex min-h-[34px] items-center gap-2.5 rounded-lg px-2 py-[5px] text-[13px] transition-colors',
            FOCUS,
            active && onWorkspace
              ? 'bg-surface-elevated text-foreground shadow-[inset_2px_0_0_var(--color-accent)]'
              : 'text-foreground/85 hover:bg-surface-elevated/60 hover:text-foreground'
          )}
        >
          <span
            aria-hidden
            className="flex size-[22px] shrink-0 items-center justify-center rounded-md border border-border-strong bg-surface-elevated text-[10px] font-semibold text-muted"
            style={client.color ? { color: client.color } : undefined}
          >
            {initials(client.name)}
          </span>
          {usage ? (
            <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
              <span className="truncate font-medium">{client.name}</span>
              <span className="flex items-center gap-[3px]">
                {usage.colors.slice(0, 5).map((color, index) => (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: identical decorative marks
                    key={index}
                    aria-hidden
                    className="h-[3px] w-3.5 rounded-sm"
                    style={{ backgroundColor: color }}
                  />
                ))}
                <span
                  className={cn(
                    'ml-1.5 truncate text-[11px] leading-none',
                    usage.down > 0 ? 'text-red-400' : 'text-faint'
                  )}
                >
                  {usage.down > 0
                    ? t('clientsPanel.down', { count: usage.down })
                    : t('clientsPanel.sessions', { count: usage.sessions })}
                </span>
              </span>
            </span>
          ) : (
            <>
              <span className="min-w-0 flex-1 truncate">{client.name}</span>
              <span className="shrink-0 text-[12px] tabular-nums text-faint">{count}</span>
            </>
          )}
        </WorkspaceLink>
      </div>
    </TreeNodeContextMenu>
  )
}

function ClientLists(): React.JSX.Element {
  const { t } = useTranslation()
  const { clients, resolveGroup, isLoading } = useOrgLookup()
  const { data: connections = [] } = useConnections()
  const { data: accesses = [] } = useAccesses()
  const { data: monitors = [] } = useConnectionMonitors()
  const tabs = useSessionsStore((s) => s.tabs)
  const pinned = useUiStore((s) => s.pinnedClients)
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const can = usePermissions()

  const { usage, counts } = useMemo(() => {
    const clientOfGroup = (groupId: string | undefined): string | null =>
      groupId ? (resolveGroup(groupId).client?.id ?? null) : null
    const groupOf = new Map([
      ...connections.map((c) => [c.id, c.groupId] as const),
      ...accesses.map((a) => [a.id, a.groupId] as const)
    ])
    const downByClient = new Map<string, number>()
    for (const monitor of monitors) {
      if (!monitor.enabled || monitor.lastStatus !== 'down') continue
      const id = clientOfGroup(groupOf.get(monitor.connectionId))
      if (id) downByClient.set(id, (downByClient.get(id) ?? 0) + 1)
    }
    const perClient = new Map<string, number>()
    for (const [groupId, count] of countItemsByGroup(connections, accesses)) {
      const id = clientOfGroup(groupId)
      if (id) perClient.set(id, (perClient.get(id) ?? 0) + count)
    }
    return {
      counts: perClient,
      usage: clientsInUse(tabs, {
        clientOf: (tab) =>
          tab.clientId ??
          clientOfGroup(groupOf.get(tab.connectionId ?? tab.accessId ?? '') ?? undefined),
        colorOf: (tab) =>
          tab.environmentName
            ? environmentStatusColor(tab.environmentName, tab.environmentColor)
            : null,
        downByClient
      })
    }
  }, [connections, accesses, monitors, tabs, resolveGroup])

  if (isLoading) {
    return (
      <div className="mt-4 flex flex-col gap-2 px-4">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-5/6" />
        <Skeleton className="h-8 w-4/6" />
      </div>
    )
  }

  const inUse = usage.flatMap((entry) => {
    const client = clients.find((c) => c.id === entry.clientId)
    return client ? [{ client, entry }] : []
  })
  const busyIds = new Set(inUse.map(({ client }) => client.id))
  const others = clients
    .filter((client) => !busyIds.has(client.id))
    .sort((a, b) => Number(pinned.includes(b.id)) - Number(pinned.includes(a.id)))
  const create = can.createClient ? () => openDialog({ type: 'client', mode: 'create' }) : undefined

  return (
    <>
      {inUse.length > 0 ? (
        <section className="mt-4" aria-label={t('clientsPanel.inUse')} data-testid="clients-in-use">
          <SectionTitle>{t('clientsPanel.inUse')}</SectionTitle>
          <div className="mt-1.5">
            {inUse.map(({ client, entry }) => (
              <ClientRow
                key={client.id}
                client={client}
                count={counts.get(client.id) ?? 0}
                usage={entry}
              />
            ))}
          </div>
        </section>
      ) : null}
      <section className="mt-4 pb-3" aria-label={t('clientsPanel.all')}>
        <SectionTitle
          to="/connections"
          action={
            create ? (
              <button
                type="button"
                aria-label={t('nav.newClient')}
                title={t('nav.newClient')}
                onClick={create}
                className={cn(
                  'flex size-5 items-center justify-center rounded-md hover:bg-surface-elevated hover:text-foreground',
                  FOCUS
                )}
              >
                <Plus className="size-3.5" />
              </button>
            ) : undefined
          }
        >
          {t('clientsPanel.all')}
        </SectionTitle>
        <div className="mt-1.5">
          {others.map((client) => (
            <ClientRow key={client.id} client={client} count={counts.get(client.id) ?? 0} />
          ))}
          {clients.length === 0 ? (
            <div className="px-4 text-[12px] text-faint">
              {create ? (
                <button type="button" className="text-link hover:underline" onClick={create}>
                  {t('clientsPanel.createFirst')}
                </button>
              ) : (
                <p data-testid="no-projects-granted">{t('workspaces.noProjectsGranted')}</p>
              )}
            </div>
          ) : null}
        </div>
      </section>
    </>
  )
}

/** Connected VPN at the foot of the panel; nothing when every VPN is off. */
function VpnCard(): React.JSX.Element | null {
  const { data: profiles = [] } = useVpnProfiles()
  const { data: states = [] } = useVpnStates()
  const connected = states.filter((state) => state.status === 'connected')
  const first = connected[0]
  const profile = profiles.find((p) => p.id === first?.profileId)
  if (!first || !profile) return null
  return (
    <WorkspaceLink
      to="/vpns"
      data-testid="clients-panel-vpn"
      className={cn(
        'm-3 flex shrink-0 flex-col gap-2 rounded-[10px] border border-border bg-background p-3 text-[13px]',
        FOCUS
      )}
    >
      <span className="flex items-center gap-2">
        <span className="size-[7px] shrink-0 rounded-full bg-emerald-400" aria-hidden />
        <span className="min-w-0 truncate font-semibold text-foreground">{profile.name}</span>
        {connected.length > 1 ? (
          <span className="text-[11px] text-faint">+{connected.length - 1}</span>
        ) : null}
        <span className="ml-auto shrink-0 text-[11px] tabular-nums text-faint">
          {elapsed(first.since)}
        </span>
      </span>
      {first.localIp ? (
        <span className="truncate font-mono text-[12px] text-muted">{first.localIp}</span>
      ) : null}
    </WorkspaceLink>
  )
}

/** Left column: workspace, search, shortcuts and clients (design board "Componente · clientes"). */
export function ClientsPanel(): React.JSX.Element {
  const { t } = useTranslation()
  const openPalette = useCommandPaletteStore((s) => s.toggle)
  return (
    <aside
      aria-label={t('nav.clients')}
      data-testid="clients-panel"
      className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-surface"
    >
      <WorkspaceSwitcher />
      <button
        type="button"
        data-testid="sidebar-search"
        onClick={openPalette}
        className={cn(
          'mx-3 flex h-[34px] shrink-0 items-center gap-2 rounded-[10px] bg-surface-elevated px-2.5 text-left text-[13px] text-muted transition-colors hover:text-foreground',
          FOCUS
        )}
      >
        <Search className="size-3.5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{t('clientsPanel.search')}</span>
        <kbd className="shrink-0 rounded-[5px] border border-border-strong px-1.5 font-sans text-[11px]">
          {shortcutDisplayLabel('commandPalette')}
        </kbd>
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <Shortcuts />
        <ClientLists />
      </div>
      <VpnCard />
    </aside>
  )
}
