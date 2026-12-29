import { CreateConnectionInputSchema } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { createTestRepositories } from '../database/test-utils'
import { buildInventoryExport, importInventory } from '../services/inventory-json'

function seed() {
  const { repos } = createTestRepositories()
  const client = repos.clients.create({ name: 'Acme' })
  const env = repos.environments.create({ clientId: client.id, name: 'Prod' })
  const group = repos.groups.create({ environmentId: env.id, name: 'App' })
  const input = {
    groupId: group.id,
    name: 'srv',
    protocol: 'ssh' as const,
    host: 'srv',
    port: 22,
    username: 'deploy',
    authMethod: 'teleport' as const,
    teleportProxy: 'bastion.example.com'
  }
  return { repos, input }
}

describe('Teleport connector of a connection', () => {
  it('is optional, saved, kept by other edits and cleared with the method', () => {
    const { repos, input } = seed()
    const plain = repos.connections.create(input)
    expect(plain.teleportAuth).toBeNull()

    const saved = repos.connections.update(plain.id, { teleportAuth: 'entra' })
    expect(saved?.teleportAuth).toBe('entra')
    expect(repos.connections.update(plain.id, { name: 'srv-2' })?.teleportAuth).toBe('entra')
    expect(repos.connections.get(plain.id)?.teleportAuth).toBe('entra')
    expect(repos.connections.update(plain.id, { authMethod: 'agent' })?.teleportAuth).toBeNull()
  })

  it('accepts only connector names', () => {
    const { input } = seed()
    const ok = (teleportAuth: string | null) =>
      CreateConnectionInputSchema.safeParse({ ...input, teleportAuth }).success
    expect([null, 'entra', 'Entra_ID-2.0'].every(ok)).toBe(true)
    expect(['', 'a b', 'a;b', '--x=y', 'a/b'].some(ok)).toBe(false)
  })

  it('travels in the inventory JSON', () => {
    const { repos, input } = seed()
    repos.connections.create({ ...input, teleportAuth: 'entra' })
    const { repos: target } = createTestRepositories()
    importInventory(target, buildInventoryExport(repos))
    expect(target.connections.list({})[0]?.teleportAuth).toBe('entra')
  })
})
