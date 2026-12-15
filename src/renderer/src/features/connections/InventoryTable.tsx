import { InventoryIcon } from '@renderer/components/InventoryIcon'
import { AccessContextMenu } from '@renderer/features/accesses/AccessContextMenu'
import { ConnectionContextMenu } from '@renderer/features/connections/ConnectionContextMenu'
import {
  groupInventory,
  type InventoryGroupId,
  type InventoryListItem,
  itemAddress,
  itemId,
  itemName
} from '@renderer/features/connections/inventory-items'
import { itemAction, openInventoryItem } from '@renderer/features/connections/open-inventory-item'
import { useConnectionMonitors } from '@renderer/hooks/use-connection-health'
import { useOrgLookup } from '@renderer/hooks/use-org-lookup'
import { useSelectedAccessId, useSelectedConnectionId } from '@renderer/hooks/use-route-selection'
import { accessTypeLabel, engineLabel } from '@renderer/lib/access-ui'
import { environmentStatusColor } from '@renderer/lib/environment-color'
import { relativeTime } from '@renderer/lib/relative-time'
import { cn } from '@renderer/lib/utils'
import { useUiStore } from '@renderer/stores/ui-store'
import type { AccessType, ConnectionHealthStatus } from '@shared/types'
import { Braces, Database, LockKeyhole, type LucideIcon, Server, Star } from 'lucide-react'
import { useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { ITEM_GROUP_TINT, ItemTypeIcon } from './ItemTypeIcon'
import { itemGroup } from './inventory-items'

const GROUP_ICON: Record<InventoryGroupId, LucideIcon> = {
  servers: Server,
  databases: Database,
  apis: Braces,
  others: LockKeyhole
}

/** What "+ add" of each section creates. */
const GROUP_CREATE: Record<InventoryGroupId, 'connection' | AccessType> = {
  servers: 'connection',
  databases: 'database',
  apis: 'api',
  others: 'login'
}

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const ROW =
  'grid grid-cols-[14px_minmax(0,1fr)_112px] items-center gap-3 @md:grid-cols-[14px_minmax(0,1fr)_minmax(0,1.3fr)_112px] @2xl:grid-cols-[14px_minmax(0,1fr)_minmax(0,1.3fr)_64px_100px_112px]'

function protocolLabel(item: InventoryListItem): string {
  if (item.kind === 'connection') return item.connection.protocol.toUpperCase()
  if (item.access.type === 'database') return engineLabel(item.access.engine)
  return accessTypeLabel(item.access.type)
}

function ItemMenu({
  item,
  children
}: {
  item: InventoryListItem
  children: React.ReactNode
}): React.JSX.Element {
  return item.kind === 'connection' ? (
    <ConnectionContextMenu connection={item.connection}>{children}</ConnectionContextMenu>
  ) : (
    <AccessContextMenu access={item.access}>{children}</AccessContextMenu>
  )
}

type InventoryTableProps = {
  title: string
  items: InventoryListItem[]
  /** Controls on the right of the title row. */
  toolbar?: React.ReactNode
  /** Says where each item lives; needed outside the page of one environment. */
  showPlace?: 'client' | 'environment'
  onCreate?: (type: 'connection' | AccessType) => void
}

export function InventoryTable({
  title,
  items,
  toolbar,
  showPlace,
  onCreate
}: InventoryTableProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const view = useUiStore((s) => s.inventoryView)
  const setView = useUiStore((s) => s.setInventoryView)
  const { data: monitors = [] } = useConnectionMonitors()
  const { resolveGroup } = useOrgLookup()
  const { setConnectionId } = useSelectedConnectionId()
  const { setAccessId } = useSelectedAccessId()
  const listRef = useRef<HTMLElement>(null)

  const statusOf = (item: InventoryListItem): ConnectionHealthStatus | null =>
    monitors.find((m) => m.enabled && m.connectionId === itemId(item))?.lastStatus ?? null
  const select = (item: InventoryListItem): void =>
    item.kind === 'connection' ? setConnectionId(itemId(item)) : setAccessId(itemId(item))
  const open = (item: InventoryListItem): void => {
    if (itemAction(item)) void openInventoryItem(item, t('inventory.openError'))
    else select(item)
  }
  const place = (item: InventoryListItem): { label: string; color?: string } | null => {
    if (!showPlace) return null
    const org = resolveGroup(
      item.kind === 'connection' ? item.connection.groupId : item.access.groupId
    )
    if (!org.environment) return null
    const color = environmentStatusColor(org.environment.name, org.environment.color)
    const label =
      showPlace === 'client'
        ? `${org.client?.name ?? ''} · ${org.environment.name}`
        : org.environment.name
    return { label, color }
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLElement>): void {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-row-focus]') ?? [])]
    const index = rows.indexOf(event.target as HTMLElement)
    if (index < 0) return
    event.preventDefault()
    rows[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus()
  }

  const dot = (item: InventoryListItem): React.JSX.Element => {
    const status = statusOf(item)
    const label = t(`inventory.status.${status ?? 'unknown'}`)
    return (
      <span
        role="img"
        aria-label={label}
        title={label}
        className={cn(
          'size-[7px] shrink-0 rounded-full',
          status === 'up' ? 'bg-emerald-400' : status === 'down' ? 'bg-red-400' : 'bg-border-strong'
        )}
      />
    )
  }

  const name = (item: InventoryListItem): React.JSX.Element => (
    <button
      type="button"
      data-row-focus
      data-testid={`inventory-item-${item.kind}-${itemId(item)}`}
      onClick={() => select(item)}
      onKeyDown={(event) => {
        if (event.key !== 'Enter') return
        event.preventDefault()
        open(item)
      }}
      className="min-w-0 truncate text-left font-medium text-foreground after:absolute after:inset-0 focus-visible:outline-none"
    >
      {itemName(item)}
    </button>
  )

  const favorite = (item: InventoryListItem): React.JSX.Element | null =>
    (item.kind === 'connection' ? item.connection : item.access).isFavorite ? (
      <Star
        className="size-3 shrink-0 fill-amber-400 text-amber-400"
        aria-label={t('inventory.isFavorite')}
      />
    ) : null

  const action = (item: InventoryListItem, className: string): React.JSX.Element | null => {
    const kind = itemAction(item)
    return kind ? (
      <button
        type="button"
        tabIndex={-1}
        onClick={() => open(item)}
        className={cn(
          'relative z-10 h-7 items-center justify-center rounded-[7px] bg-accent/20 px-3 whitespace-nowrap text-[12px] font-semibold text-link transition-colors hover:bg-accent/30',
          className
        )}
      >
        {t(`inventory.${kind}`)}
      </button>
    ) : null
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: arrow keys move between the row buttons
    <section
      ref={listRef}
      aria-label={title}
      data-testid="inventory-table"
      onKeyDown={onKeyDown}
      className="@container overflow-hidden rounded-xl border border-border bg-surface text-[13px]"
    >
      <div className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 px-4 py-1.5 text-[12px] text-muted">
        <strong className="mr-auto text-[13px] font-semibold text-foreground">{title}</strong>
        {toolbar}
        <button
          type="button"
          onClick={() => setView(view === 'list' ? 'grid' : 'list')}
          className={cn(
            'h-[26px] rounded-md border border-border px-2 transition-colors hover:text-foreground',
            FOCUS
          )}
        >
          {t(view === 'list' ? 'inventory.grid' : 'inventory.list')}
        </button>
      </div>
      {groupInventory(items).map((group) => {
        const Icon = GROUP_ICON[group.id]
        return (
          <div key={group.id}>
            <div className="flex h-[34px] items-center gap-2 border-t border-line bg-deep px-4 text-[12px] font-semibold text-muted">
              <Icon className="size-3.5 shrink-0" aria-hidden />
              <span>{t(`inventory.groups.${group.id}`)}</span>
              <span className="font-normal text-faint">{group.items.length}</span>
              {onCreate ? (
                <button
                  type="button"
                  onClick={() => onCreate(GROUP_CREATE[group.id])}
                  className={cn(
                    'ml-auto rounded font-normal text-faint hover:text-foreground',
                    FOCUS
                  )}
                >
                  + {t('inventory.add')}
                </button>
              ) : null}
            </div>
            {view === 'list' ? (
              <ul>
                {group.items.map((item) => {
                  const where = place(item)
                  const last = item.kind === 'connection' ? item.connection.lastConnectedAt : null
                  const down = statusOf(item) === 'down'
                  return (
                    <li key={itemId(item)}>
                      <ItemMenu item={item}>
                        <div
                          className={cn(
                            ROW,
                            'group/row relative h-10 border-t border-line px-4 transition-colors hover:bg-surface-elevated/60 focus-within:bg-surface-elevated/60 has-[[data-row-focus]:focus-visible]:shadow-[inset_2px_0_0_var(--color-accent)]'
                          )}
                        >
                          {dot(item)}
                          <span className="flex min-w-0 items-center gap-2">
                            <ItemTypeIcon item={item} size="sm" />
                            {name(item)}
                            {favorite(item)}
                            {where ? (
                              <span className="inline-flex min-w-0 shrink items-center gap-1.5 truncate text-[11px] text-faint">
                                <span
                                  aria-hidden
                                  className="size-1.5 shrink-0 rounded-full"
                                  style={{ backgroundColor: where.color }}
                                />
                                <span className="truncate">{where.label}</span>
                              </span>
                            ) : null}
                          </span>
                          <span className="hidden truncate font-mono text-[12px] text-muted @md:block">
                            {itemAddress(item)}
                          </span>
                          <span className="hidden truncate text-[12px] text-muted @2xl:block">
                            {protocolLabel(item)}
                          </span>
                          <span
                            className={cn(
                              'hidden truncate text-right text-[12px] @2xl:block',
                              down ? 'text-red-400' : 'text-faint'
                            )}
                          >
                            {down
                              ? t('inventory.status.down')
                              : last
                                ? relativeTime(last, i18n.language)
                                : '—'}
                          </span>
                          <span className="flex justify-end">
                            {action(
                              item,
                              'hidden w-full group-hover/row:flex group-focus-within/row:flex'
                            )}
                            <span
                              aria-hidden
                              className="pr-1 text-[12px] text-faint group-hover/row:hidden group-focus-within/row:hidden"
                            >
                              ↵
                            </span>
                          </span>
                        </div>
                      </ItemMenu>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <ul className="grid grid-cols-1 gap-2.5 border-t border-line p-3 @lg:grid-cols-2 @4xl:grid-cols-3">
                {group.items.map((item) => {
                  const source = item.kind === 'connection' ? item.connection : item.access
                  return (
                    <li key={itemId(item)}>
                      <ItemMenu item={item}>
                        <div className="relative flex items-center gap-3 rounded-[10px] border border-border bg-background p-3 transition-colors hover:border-border-strong has-[[data-row-focus]:focus-visible]:border-accent">
                          <span
                            className={cn(
                              'flex size-8 shrink-0 items-center justify-center rounded-lg',
                              ITEM_GROUP_TINT[itemGroup(item)]
                            )}
                            style={source.color ? { color: source.color } : undefined}
                          >
                            <InventoryIcon
                              className="size-4"
                              icon={source.icon}
                              protocol={
                                item.kind === 'connection' ? item.connection.protocol : null
                              }
                              accessType={item.kind === 'access' ? item.access.type : null}
                              engine={item.kind === 'access' ? item.access.engine : null}
                            />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-center gap-2">
                              {name(item)}
                              {dot(item)}
                              {favorite(item)}
                            </span>
                            <span className="block truncate font-mono text-[11.5px] text-faint">
                              {itemAddress(item)}
                            </span>
                          </span>
                          {action(item, 'flex shrink-0')}
                        </div>
                      </ItemMenu>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        )
      })}
      <div
        aria-hidden
        className="flex h-8 items-center gap-4 border-t border-line bg-deep px-4 text-[11.5px] text-faint"
      >
        <span>↑↓ {t('inventory.hint.move')}</span>
        <span>↵ {t('inventory.hint.connect')}</span>
        <span>F {t('inventory.hint.filter')}</span>
      </div>
    </section>
  )
}
