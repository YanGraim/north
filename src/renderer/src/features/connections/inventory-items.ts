import type { Access, Connection } from '@shared/types'

export type InventoryListItem =
  | { kind: 'connection'; connection: Connection }
  | { kind: 'access'; access: Access; lastUsedAt?: string | null }

export type InventoryGroupId = 'servers' | 'databases' | 'apis' | 'others'

export type InventoryGroup = { id: InventoryGroupId; items: InventoryListItem[] }

const FILE_OR_WEB = new Set(['sftp', 'ftp', 'http', 'https'])

export function itemId(item: InventoryListItem): string {
  return item.kind === 'connection' ? item.connection.id : item.access.id
}

export function itemName(item: InventoryListItem): string {
  return item.kind === 'connection' ? item.connection.name : item.access.name
}

/** "deploy@10.0.1.21", "10.0.2.5:5432/erp", "api.acme.com.br". */
export function itemAddress(item: InventoryListItem): string {
  if (item.kind === 'connection') {
    const { username, host, port, protocol } = item.connection
    const address = `${username ? `${username}@` : ''}${host}`
    return protocol === 'ssh' && port === 22 ? address : `${address}:${port}`
  }
  const { access } = item
  if (access.type === 'database') {
    const host = [access.host, access.port].filter(Boolean).join(':')
    return [host, access.database].filter(Boolean).join('/') || '—'
  }
  return access.url?.replace(/^https?:\/\//, '').replace(/\/$/, '') || access.username || '—'
}

export function itemGroup(item: InventoryListItem): InventoryGroupId {
  if (item.kind === 'connection') {
    if (item.connection.protocol === 'http' || item.connection.protocol === 'https') return 'apis'
    return FILE_OR_WEB.has(item.connection.protocol) ? 'others' : 'servers'
  }
  if (item.access.type === 'database') return 'databases'
  return item.access.type === 'api' ? 'apis' : 'others'
}

/** Sections of the client page, in reading order; empty ones are left out. */
export function groupInventory(items: InventoryListItem[]): InventoryGroup[] {
  return (['servers', 'databases', 'apis', 'others'] as const)
    .map((id) => ({ id, items: items.filter((item) => itemGroup(item) === id) }))
    .filter((group) => group.items.length > 0)
}

export function itemLastUsed(item: InventoryListItem): string | null {
  return (item.kind === 'connection' ? item.connection.lastConnectedAt : item.lastUsedAt) ?? null
}

function lastUsed(item: InventoryListItem): number {
  const iso = itemLastUsed(item)
  return iso ? Date.parse(iso) : 0
}

export function sortInventory(
  items: InventoryListItem[],
  sort: 'name' | 'lastAccess'
): InventoryListItem[] {
  const byName = (a: InventoryListItem, b: InventoryListItem): number =>
    itemName(a).localeCompare(itemName(b), undefined, { numeric: true })
  return [...items].sort((a, b) =>
    sort === 'lastAccess' ? lastUsed(b) - lastUsed(a) || byName(a, b) : byName(a, b)
  )
}

/** Latest used items, for the "pick up where you left off" cards. */
export function recentItems(items: InventoryListItem[], limit: number): InventoryListItem[] {
  return sortInventory(
    items.filter((item) => lastUsed(item) > 0),
    'lastAccess'
  ).slice(0, limit)
}

/** Match on name or address, ignoring case and accents. */
export function filterInventory(items: InventoryListItem[], query: string): InventoryListItem[] {
  const plain = (text: string): string =>
    text
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
  const needle = plain(query.trim())
  if (!needle) return items
  return items.filter((item) => plain(`${itemName(item)} ${itemAddress(item)}`).includes(needle))
}
