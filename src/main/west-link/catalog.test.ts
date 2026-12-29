import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase } from '../database/test-utils'
import { createRepositories } from '../repositories'
import { WorkspacesRepository } from '../repositories/workspaces-repository'
import { CredentialVault, FakeEncryptor } from '../vault'
import type { InventoryStore } from '../workspaces/inventory-store'
import { startTestServer } from '../workspaces/test-server'
import type { WorkflowStore } from '../workspaces/workflow-store'
import { WorkspaceRegistry } from '../workspaces/workspace-registry'
import { createWestCatalog } from './catalog'

let server: Awaited<ReturnType<typeof startTestServer>>
beforeAll(async () => {
  server = await startTestServer()
}, 60_000)
afterAll(() => server.stop())

const SECRETS = ['10.9.8.7', 'maria-root', 'nota secreta', 'rm -rf', 'chave.pem']

/** One client with an SSH server, a desktop and a workflow, full of what must not leave North. */
async function fill(inventory: InventoryStore, workflows: WorkflowStore, name: string) {
  const client = await inventory.clients.create({ name, notes: 'nota secreta', color: '#3d8bfd' })
  const environment = await inventory.environments.create({ clientId: client.id, name: 'Prod' })
  const group = await inventory.groups.create({ environmentId: environment.id, name: 'Site' })
  const base = {
    groupId: group.id,
    host: '10.9.8.7',
    username: 'maria-root',
    notes: 'nota secreta',
    defaultCommand: 'rm -rf /tmp/x',
    authMethod: 'password' as const
  }
  const web = await inventory.connections.create({
    ...base,
    name: 'web-01',
    protocol: 'ssh',
    port: 22
  })
  const desktop = await inventory.connections.create({
    ...base,
    name: 'desktop',
    protocol: 'rdp',
    port: 3389
  })
  const deploy = await workflows.workflows.create({
    groupId: group.id,
    name: 'Deploy',
    description: 'nota secreta'
  })
  return { client, web, desktop, deploy }
}

async function person(email: string) {
  const db = createTestDatabase()
  const local = createRepositories(db)
  const registry = new WorkspaceRegistry({
    workspaces: new WorkspacesRepository(db),
    local,
    vault: new CredentialVault(local.credentials, new FakeEncryptor()),
    liveEvents: false
  })
  const organization = await registry.addOrganization({ serverUrl: server.url, email })
  return { registry, organization, catalog: createWestCatalog(registry) }
}

describe('west catalog', () => {
  it('shows only names, from every workspace, without changing the one on the screen', async () => {
    const { registry, organization, catalog } = await person('admin@acme.com')
    await server.makeAdmin('admin@acme.com')
    const mine = await fill(registry.inventory(), registry.workflows(), 'Pessoal SA')
    const source = await registry.sourceOf(organization.id)
    const theirs = await fill(source.inventory, source.workflows, 'Acme')
    await fill(source.inventory, source.workflows, 'Outro')

    const workspaces = await catalog.workspaces()
    expect(workspaces.map(({ organization, available }) => [organization, available])).toEqual([
      [false, true],
      [true, true]
    ])
    expect(workspaces[1].clients.map(({ name }) => name)).toEqual(['Acme', 'Outro'])
    const servers = await catalog.servers(organization.id, theirs.client.id)
    // The desktop is not a server of SSH, and the other client stays out.
    expect(servers).toEqual([
      {
        id: theirs.web.id,
        name: 'web-01',
        environment: 'Prod',
        group: 'Site',
        workflows: [{ id: theirs.deploy.id, name: 'Deploy' }]
      }
    ])
    const local = await catalog.servers('local', mine.client.id)
    expect(local?.map(({ id }) => id)).toEqual([mine.web.id])
    const sent = JSON.stringify([workspaces, servers, local])
    for (const secret of SECRETS) expect(sent).not.toContain(secret)
    expect(registry.activeId()).toBe('local')

    // Each id only counts in its own place.
    expect(await catalog.exists(organization.id, theirs.web.id, theirs.deploy.id)).toBe(true)
    expect(await catalog.exists(organization.id, theirs.web.id, randomUUID())).toBe(false)
    expect(await catalog.exists(organization.id, theirs.desktop.id, null)).toBe(false)
    expect(await catalog.exists('local', theirs.web.id, null)).toBe(false)
    expect(await catalog.servers('local', theirs.client.id)).toBeNull()
  })

  it('shows nothing that the person cannot see, and nothing after the access ends', async () => {
    const admin = await person('admin@acme.com')
    await server.makeAdmin('admin@acme.com')
    const source = await admin.registry.sourceOf(admin.organization.id)
    const acme = await fill(source.inventory, source.workflows, 'Restrito')

    const { organization, catalog } = await person('novato@acme.com')
    const [, before] = await catalog.workspaces()
    expect(before).toMatchObject({ available: true, clients: [] })
    expect(await catalog.servers(organization.id, acme.client.id)).toBeNull()
    expect(await catalog.exists(organization.id, acme.web.id, null)).toBe(false)

    await server.db.query('UPDATE users SET disabled_at = now() WHERE email = $1', [
      'novato@acme.com'
    ])
    const [local, after] = await catalog.workspaces()
    expect(local.available).toBe(true)
    expect(after).toMatchObject({ available: false, clients: [] })
    await expect(catalog.servers(organization.id, acme.client.id)).rejects.toThrow()
  })
})
