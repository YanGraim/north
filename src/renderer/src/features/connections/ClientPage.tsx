import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { AddMenu, FilterInput, SortSelect } from '@renderer/features/connections/InventoryControls'
import { InventoryTable } from '@renderer/features/connections/InventoryTable'
import {
  filterInventory,
  type InventoryListItem,
  itemAddress,
  itemId,
  itemLastUsed,
  itemName,
  recentItems,
  sortInventory
} from '@renderer/features/connections/inventory-items'
import { itemAction, openInventoryItem } from '@renderer/features/connections/open-inventory-item'
import { TreeNodeContextMenu } from '@renderer/features/navigation/TreeNodeContextMenu'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { useClient } from '@renderer/hooks/use-clients'
import { useConnectionMonitors } from '@renderer/hooks/use-connection-health'
import { useConnections } from '@renderer/hooks/use-connections'
import { useEnvironments } from '@renderer/hooks/use-environments'
import { useGroups } from '@renderer/hooks/use-groups'
import { useConnectionHistory } from '@renderer/hooks/use-history'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { useClientFilters, useSelectedConnectionId } from '@renderer/hooks/use-route-selection'
import { useVpnProfiles, useVpnStates } from '@renderer/hooks/use-vpn'
import { accessTypeLabel, engineLabel } from '@renderer/lib/access-ui'
import { environmentStatusColor } from '@renderer/lib/environment-color'
import { initials } from '@renderer/lib/initials'
import { relativeTime } from '@renderer/lib/relative-time'
import { cn } from '@renderer/lib/utils'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { useUiStore } from '@renderer/stores/ui-store'
import type { AccessType, Environment } from '@shared/types'
import { ChevronDown, Star } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { ClientVersions } from './ClientVersions'
import { ItemTypeIcon } from './ItemTypeIcon'

/** `?env=all` means "Todos"; no parameter means the first environment with items. */
const ALL = 'all'

function kindLabel(item: InventoryListItem): string {
  if (item.kind === 'connection') return item.connection.protocol.toUpperCase()
  return item.access.type === 'database'
    ? engineLabel(item.access.engine)
    : accessTypeLabel(item.access.type)
}

function ContinueCard({
  item,
  color,
  primary
}: {
  item: InventoryListItem
  color?: string
  primary: boolean
}): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const action = itemAction(item)
  const last = itemLastUsed(item)
  return (
    <article className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-surface py-3.5 pr-3.5 pl-4">
      <span
        aria-hidden
        className="w-[3px] self-stretch rounded-sm bg-border-strong"
        style={{ backgroundColor: color }}
      />
      <ItemTypeIcon item={item} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] text-muted">
          {kindLabel(item)}
          {last ? ` · ${relativeTime(last, i18n.language)}` : ''}
        </div>
        <div className="mt-1 truncate text-[15px] font-semibold text-foreground">
          {itemName(item)}
        </div>
        <div className="mt-0.5 truncate font-mono text-[11.5px] text-faint">
          {itemAddress(item)}
        </div>
      </div>
      {action ? (
        <button
          type="button"
          onClick={() => void openInventoryItem(item, t('inventory.openError'))}
          className={cn(
            'h-8 shrink-0 whitespace-nowrap rounded-lg px-3.5 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            primary
              ? 'bg-accent font-semibold text-accent-foreground hover:bg-accent/90'
              : 'bg-surface-elevated font-medium text-foreground hover:bg-border'
          )}
        >
          {t(`inventory.${action}`)}
        </button>
      ) : null}
    </article>
  )
}

function EnvironmentTab({
  environment,
  clientId,
  count,
  down,
  active,
  onSelect
}: {
  environment: Environment
  clientId: string
  count: number
  down: boolean
  active: boolean
  onSelect: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const color = environmentStatusColor(environment.name, environment.color)
  return (
    <TreeNodeContextMenu kind="environment" environment={environment} clientId={clientId}>
      <button
        type="button"
        role="tab"
        aria-selected={active}
        data-testid={`client-env-tab-${environment.id}`}
        onClick={onSelect}
        className={cn(
          '-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-3 text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          active
            ? 'font-semibold text-foreground'
            : 'border-transparent text-muted hover:text-foreground'
        )}
        style={active ? { borderColor: color } : undefined}
      >
        <span className="max-w-[12rem] truncate">{environment.name}</span>
        <span className={cn('font-normal', active ? 'text-muted' : 'text-faint')}>{count}</span>
        {down ? (
          <span
            title={t('clientPage.somethingDown')}
            className="size-1.5 rounded-full bg-red-400"
          />
        ) : null}
      </button>
    </TreeNodeContextMenu>
  )
}

/** Client page (design board "Cliente"): environments, recent items, inventory and status. */
export function ClientPage(): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const { clientId = '' } = useParams()
  const { data: client } = useClient(clientId)
  const { data: environments = [] } = useEnvironments(clientId)
  const { data: allGroups = [] } = useGroups()
  const { data: connections = [] } = useConnections({ clientId })
  const { data: accesses = [] } = useAccesses({ clientId })
  const { data: history = [] } = useConnectionHistory({ limit: 500 })
  const { data: monitors = [] } = useConnectionMonitors()
  const { data: vpnProfiles = [] } = useVpnProfiles()
  const { data: vpnStates = [] } = useVpnStates()
  const { environmentId: rawEnv, groupId, setEnvironmentId, setGroupId } = useClientFilters()
  const { setConnectionId } = useSelectedConnectionId()
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const pinned = useUiStore((s) => s.pinnedClients.includes(clientId))
  const togglePinned = useUiStore((s) => s.togglePinnedClient)
  const setLastClientId = useUiStore((s) => s.setLastClientId)
  const sort = useUiStore((s) => s.listSort)
  const can = usePermissions()
  const [query, setQuery] = useState('')

  useEffect(() => {
    if (clientId) setLastClientId(clientId)
  }, [clientId, setLastClientId])

  const envOfGroup = useMemo(
    () => new Map(allGroups.map((group) => [group.id, group.environmentId])),
    [allGroups]
  )

  const items = useMemo((): InventoryListItem[] => {
    const lastAccess = new Map<string, string>()
    for (const entry of history) {
      if (!entry.accessId || lastAccess.has(entry.accessId)) continue
      lastAccess.set(entry.accessId, entry.connectedAt)
    }
    return [
      ...connections.map((connection) => ({ kind: 'connection' as const, connection })),
      ...accesses.map((access) => ({
        kind: 'access' as const,
        access,
        lastUsedAt: lastAccess.get(access.id) ?? null
      }))
    ]
  }, [connections, accesses, history])

  const groupOf = (item: InventoryListItem): string =>
    item.kind === 'connection' ? item.connection.groupId : item.access.groupId
  const envOf = (item: InventoryListItem): string | undefined => envOfGroup.get(groupOf(item))
  const downIds = new Set(
    monitors.filter((m) => m.enabled && m.lastStatus === 'down').map((m) => m.connectionId)
  )

  const firstFilled = environments.find((env) => items.some((item) => envOf(item) === env.id))
  const environmentId = rawEnv === ALL ? null : (rawEnv ?? firstFilled?.id ?? null)
  const environment = environments.find((env) => env.id === environmentId) ?? null
  const groups = allGroups.filter((group) => group.environmentId === environmentId)
  const group = groups.find((g) => g.id === groupId) ?? null

  const inScope = items.filter(
    (item) =>
      (!environmentId || envOf(item) === environmentId) && (!group || groupOf(item) === group.id)
  )
  const shown = sortInventory(filterInventory(inScope, query), sort)
  const recent = recentItems(
    inScope.filter((item) => itemAction(item) !== null),
    3
  )

  const vpn = vpnProfiles.find((profile) => profile.clientId === clientId)
  const vpnState = vpn ? vpnStates.find((state) => state.profileId === vpn.id) : undefined
  const lastUsed = recentItems(items, 1)[0]
  const lastUsedAt = lastUsed ? itemLastUsed(lastUsed) : null
  const subtitle = [
    vpn
      ? t(
          vpnState?.status === 'connected'
            ? 'clientPage.vpnOn'
            : vpnState?.status === 'error'
              ? 'clientPage.vpnError'
              : 'clientPage.vpnOff',
          { name: vpn.name }
        )
      : null,
    lastUsedAt
      ? t('clientPage.lastConnection', { when: relativeTime(lastUsedAt, i18n.language) })
      : null
  ]
    .filter(Boolean)
    .join(' · ')

  const attention = [
    ...items
      .filter((item) => item.kind === 'connection' && downIds.has(itemId(item)))
      .map((item) => ({
        id: itemId(item),
        tone: 'bg-red-400',
        shadow: 'shadow-[inset_2px_0_0_#f87171]',
        title: t('clientPage.down', { name: itemName(item) }),
        detail: t('clientPage.seeDetails'),
        onClick: () => setConnectionId(itemId(item))
      })),
    ...(vpn && vpnState?.status === 'error'
      ? [
          {
            id: vpn.id,
            tone: 'bg-amber-400',
            shadow: 'shadow-[inset_2px_0_0_#fbbf24]',
            title: t('clientPage.vpnError', { name: vpn.name }),
            detail: vpnState.lastError?.message ?? '',
            onClick: undefined
          }
        ]
      : [])
  ]

  const names = new Map(items.map((item) => [itemId(item), itemName(item)]))
  const activity = [
    ...history
      .filter((entry) => names.has(entry.connectionId ?? entry.accessId ?? ''))
      .map((entry) => ({
        at: entry.connectedAt,
        text: t(entry.success ? 'clientPage.activity.opened' : 'clientPage.activity.failed', {
          name: names.get(entry.connectionId ?? entry.accessId ?? '')
        })
      })),
    ...items.map((item) => ({
      at: item.kind === 'connection' ? item.connection.createdAt : item.access.createdAt,
      text: t('clientPage.activity.added', { name: itemName(item) })
    }))
  ]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .filter((entry, index, all) => all.findIndex((other) => other.text === entry.text) === index)
    .slice(0, 5)
  const when = (iso: string): string => {
    const date = new Date(iso)
    return date.toDateString() === new Date().toDateString()
      ? date.toLocaleTimeString(i18n.language, { hour: '2-digit', minute: '2-digit' })
      : relativeTime(iso, i18n.language)
  }

  const create = (type: 'connection' | AccessType): void => {
    const defaults = {
      clientId,
      environmentId: environmentId ?? undefined,
      groupId: group?.id ?? (groups.length === 1 ? groups[0].id : undefined)
    }
    if (type === 'connection') openDialog({ type: 'connection', mode: 'create', ...defaults })
    else openDialog({ type: 'access', mode: 'create', accessType: type, ...defaults })
  }
  const canEdit = can.edit({ clientId })

  if (!client) return <div className="flex-1" />

  return (
    <div className="h-full min-h-0 overflow-y-auto" data-testid="client-page">
      <div className="flex min-w-0 flex-col gap-4 px-8 py-5">
        <header className="flex flex-wrap items-center gap-3.5">
          <span
            aria-hidden
            className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-surface-elevated text-[15px] font-bold text-foreground/85"
            style={client.color ? { color: client.color } : undefined}
          >
            {initials(client.name)}
          </span>
          <div className="min-w-[200px] flex-1">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">
              {client.name}
            </h1>
            {subtitle ? <p className="mt-0.5 truncate text-[13px] text-muted">{subtitle}</p> : null}
          </div>
          <button
            type="button"
            aria-pressed={pinned}
            aria-label={t(pinned ? 'clientPage.unpin' : 'clientPage.pin')}
            title={t(pinned ? 'clientPage.unpin' : 'clientPage.pin')}
            onClick={() => togglePinned(clientId)}
            className="flex size-9 items-center justify-center rounded-[10px] border border-border text-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Star className={cn('size-4', pinned && 'fill-amber-400 text-amber-400')} />
          </button>
          {canEdit ? (
            <Button
              type="button"
              variant="outline"
              className="rounded-[10px] border-border bg-transparent"
              onClick={() => openDialog({ type: 'client', mode: 'edit', id: clientId })}
            >
              {t('common.edit')}
            </Button>
          ) : null}
          {canEdit ? (
            <AddMenu onCreate={create}>
              <DropdownMenuItem
                onSelect={() => openDialog({ type: 'environment', mode: 'create', clientId })}
              >
                {t('clientPage.newEnvironment')}
              </DropdownMenuItem>
              {environmentId ? (
                <DropdownMenuItem
                  onSelect={() => openDialog({ type: 'group', mode: 'create', environmentId })}
                >
                  {t('clientPage.newGroup')}
                </DropdownMenuItem>
              ) : null}
            </AddMenu>
          ) : null}
        </header>

        <div className="flex flex-wrap items-end gap-4 border-b border-border">
          <div
            role="tablist"
            aria-label={t('clientPage.environmentsLabel')}
            className="flex min-w-0 gap-6 overflow-x-auto [scrollbar-width:none]"
          >
            {environments.map((env) => {
              const envItems = items.filter((item) => envOf(item) === env.id)
              return (
                <EnvironmentTab
                  key={env.id}
                  environment={env}
                  clientId={clientId}
                  count={envItems.length}
                  down={envItems.some((item) => downIds.has(itemId(item)))}
                  active={environmentId === env.id}
                  onSelect={() => setEnvironmentId(env.id)}
                />
              )
            })}
            <button
              type="button"
              role="tab"
              aria-selected={!environmentId}
              data-testid="client-env-tab-all"
              onClick={() => setEnvironmentId(ALL)}
              className={cn(
                '-mb-px shrink-0 border-b-2 pb-3 text-[13px] transition-colors',
                !environmentId
                  ? 'border-accent font-semibold text-foreground'
                  : 'border-transparent text-muted hover:text-foreground'
              )}
            >
              {t('clientPage.allEnvironments')}
            </button>
          </div>
          <div className="mb-2 ml-auto">
            <FilterInput
              value={query}
              onChange={setQuery}
              placeholder={t('clientPage.filter', { name: client.name })}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-start gap-7">
          <div className="min-w-0 flex-[999_1_520px]">
            {recent.length > 0 && !query ? (
              <section
                aria-label={t('clientPage.continue')}
                className="mb-4 grid gap-3"
                style={{
                  gridTemplateColumns: `repeat(auto-fill, minmax(${recent.length === 1 ? '100%' : '240px'}, 1fr))`
                }}
              >
                {recent.map((item, index) => (
                  <ContinueCard
                    key={itemId(item)}
                    item={item}
                    primary={index === 0}
                    color={(() => {
                      const env = environments.find((e) => e.id === envOf(item))
                      return env ? environmentStatusColor(env.name, env.color) : undefined
                    })()}
                  />
                ))}
              </section>
            ) : null}
            <InventoryTable
              title={t('clientPage.itemsIn', {
                count: shown.length,
                place: group?.name ?? environment?.name ?? t('clientPage.allEnvironments')
              })}
              items={shown}
              showPlace={environmentId ? undefined : 'environment'}
              onCreate={canEdit ? create : undefined}
              toolbar={
                <>
                  {groups.length > 0 ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger className="flex h-[26px] items-center gap-1.5 rounded-md bg-surface-elevated px-2 text-[12px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                        {group?.name ?? t('clientPage.allGroups')}
                        <ChevronDown className="size-3" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setGroupId(null)}>
                          {t('clientPage.allGroups')}
                        </DropdownMenuItem>
                        {groups.map((g) => (
                          <TreeNodeContextMenu
                            key={g.id}
                            kind="group"
                            group={g}
                            clientId={clientId}
                            environmentId={g.environmentId}
                          >
                            <DropdownMenuItem onSelect={() => setGroupId(g.id)}>
                              {g.name}
                            </DropdownMenuItem>
                          </TreeNodeContextMenu>
                        ))}
                        {canEdit && group ? (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onSelect={() =>
                                openDialog({ type: 'group', mode: 'edit', id: group.id })
                              }
                            >
                              {t('clientPage.editGroup')}
                            </DropdownMenuItem>
                          </>
                        ) : null}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                  <SortSelect />
                </>
              }
            />
            {shown.length === 0 ? (
              <p className="px-4 py-6 text-center text-[13px] text-faint">
                {query ? t('clientPage.noMatch') : t('clientPage.empty')}
              </p>
            ) : null}
          </div>

          <aside
            aria-label={t('clientPage.status')}
            className="flex max-w-[300px] min-w-0 flex-[1_1_260px] flex-col gap-4"
          >
            {attention.length > 0 ? (
              <section className="rounded-xl border border-border bg-surface p-4">
                <h2 className="mb-2.5 text-[13px] font-semibold text-muted">
                  {t('clientPage.attention')}
                </h2>
                <div className="flex flex-col gap-2">
                  {attention.map((entry) => (
                    <div
                      key={entry.id}
                      className={cn(
                        'rounded-[10px] border border-border bg-surface px-3.5 py-3',
                        entry.shadow
                      )}
                    >
                      <div className="font-semibold text-foreground">{entry.title}</div>
                      {entry.onClick ? (
                        <button
                          type="button"
                          onClick={entry.onClick}
                          className="mt-0.5 text-[12px] text-link hover:underline"
                        >
                          {entry.detail}
                        </button>
                      ) : (
                        <div className="mt-0.5 text-[12px] text-muted">{entry.detail}</div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            ) : null}
            <section className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-2 flex items-center text-[13px] font-semibold text-muted">
                <span className="flex-1">{t('clientPage.notes')}</span>
                {canEdit ? (
                  <button
                    type="button"
                    className="text-[12px] font-normal text-link hover:underline"
                    onClick={() => openDialog({ type: 'client', mode: 'edit', id: clientId })}
                  >
                    {t('common.edit')}
                  </button>
                ) : null}
              </h2>
              <p className="text-[13px] leading-relaxed whitespace-pre-line text-foreground/80">
                {client.notes?.trim() || (
                  <span className="text-faint">{t('clientPage.noNotes')}</span>
                )}
              </p>
            </section>
            <ClientVersions connections={connections} canEdit={canEdit} />
            {activity.length > 0 ? (
              <section className="rounded-xl border border-border bg-surface p-4">
                <h2 className="mb-1.5 text-[13px] font-semibold text-muted">
                  {t('clientPage.activityTitle')}
                </h2>
                {activity.map((entry, index) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: a fixed short list
                    key={index}
                    className="flex gap-3 border-b border-line py-2 text-[13px]"
                  >
                    <span className="w-[4.5rem] shrink-0 truncate text-[12px] text-faint">
                      {when(entry.at)}
                    </span>
                    <span className="min-w-0 text-foreground/80">{entry.text}</span>
                  </div>
                ))}
              </section>
            ) : null}
          </aside>
        </div>
      </div>
    </div>
  )
}
