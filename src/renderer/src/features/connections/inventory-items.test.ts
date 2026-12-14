import type { Access, Connection } from '@shared/types'
import { describe, expect, it } from 'vitest'
import {
  filterInventory,
  groupInventory,
  type InventoryListItem,
  itemAddress,
  itemName,
  recentItems,
  sortInventory
} from './inventory-items'

const conn = (name: string, extra: Partial<Connection> = {}): InventoryListItem => ({
  kind: 'connection',
  connection: {
    id: name,
    name,
    protocol: 'ssh',
    host: '10.0.0.1',
    port: 22,
    username: 'deploy',
    lastConnectedAt: null,
    ...extra
  } as Connection
})
const acc = (name: string, extra: Partial<Access> = {}): InventoryListItem => ({
  kind: 'access',
  access: { id: name, name, type: 'login', url: null, username: null, ...extra } as Access
})

describe('itemAddress', () => {
  it('hides only the default SSH port', () => {
    expect(itemAddress(conn('a'))).toBe('deploy@10.0.0.1')
    expect(itemAddress(conn('a', { port: 2222 }))).toBe('deploy@10.0.0.1:2222')
  })
  it('describes databases and URLs, and never comes out empty', () => {
    expect(
      itemAddress(acc('pg', { type: 'database', host: 'db', port: 5432, database: 'erp' }))
    ).toBe('db:5432/erp')
    expect(itemAddress(acc('api', { type: 'api', url: 'https://api.acme.com/' }))).toBe(
      'api.acme.com'
    )
    expect(itemAddress(acc('x'))).toBe('—')
  })
})

describe('groupInventory', () => {
  it('orders sections and drops empty ones', () => {
    const groups = groupInventory([
      acc('login'),
      acc('pg', { type: 'database' }),
      conn('files', { protocol: 'sftp' }),
      conn('srv')
    ])
    expect(groups.map((g) => [g.id, g.items.map(itemName)])).toEqual([
      ['servers', ['srv']],
      ['databases', ['pg']],
      ['others', ['login', 'files']]
    ])
  })
})

describe('sorting and filtering', () => {
  const items = [
    conn('app-10', { lastConnectedAt: '2026-12-01T00:00:00Z' }),
    conn('app-2', { lastConnectedAt: '2026-12-02T00:00:00Z' }),
    acc('Produção')
  ]
  it('sorts numbers naturally and by last use', () => {
    expect(sortInventory(items, 'name').map(itemName)).toEqual(['app-2', 'app-10', 'Produção'])
    expect(sortInventory(items, 'lastAccess').map(itemName)[0]).toBe('app-2')
  })
  it('keeps only used items as recent', () => {
    expect(recentItems(items, 3).map(itemName)).toEqual(['app-2', 'app-10'])
  })
  it('ignores accents and searches the address', () => {
    expect(filterInventory(items, 'producao').map(itemName)).toEqual(['Produção'])
    expect(filterInventory(items, '10.0.0.1')).toHaveLength(2)
  })
})
