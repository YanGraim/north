import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createTestDatabase } from '../database/test-utils'
import { createRepositories } from '../repositories'
import { WorkspacesRepository } from '../repositories/workspaces-repository'
import { CredentialVault, FakeEncryptor } from '../vault'
import { startTestServer } from './test-server'
import { WorkspaceRegistry } from './workspace-registry'

/** REC-029: the same pipeline store, on this computer or on the North Server. */
let server: Awaited<ReturnType<typeof startTestServer>>

beforeAll(async () => {
  server = await startTestServer()
}, 60_000)
afterAll(() => server.stop())

const YAML = 'name: Deploy\njobs:\n  a:\n    runs-on: web-01\n    steps:\n      - run: echo hi\n'
const STEP = {
  key: 'a::web-01::0',
  jobId: 'a',
  target: 'web-01',
  index: 0,
  name: 'echo',
  status: 'queued' as const,
  exitCode: null,
  startedAt: null,
  finishedAt: null,
  log: ''
}
const DEF = {
  name: 'Deploy',
  env: {},
  secrets: [],
  schedule: [],
  poll: null,
  inputs: [],
  jobs: []
}

let seq = 0
async function workspace(kind: 'local' | 'remote') {
  const db = createTestDatabase()
  const local = createRepositories(db)
  const vault = new CredentialVault(local.credentials, new FakeEncryptor())
  const registry = new WorkspaceRegistry({
    workspaces: new WorkspacesRepository(db),
    local,
    vault,
    liveEvents: false
  })
  if (kind === 'remote') {
    const email = `pl-${++seq}@acme.com`
    const org = await registry.addOrganization({ serverUrl: server.url, email })
    await server.makeAdmin(email)
    await registry.activate(org.id)
  }
  const inventory = registry.inventory()
  const client = await inventory.clients.create({ name: `Acme ${++seq}` })
  const env = await inventory.environments.create({ clientId: client.id, name: 'Prod' })
  const group = await inventory.groups.create({ environmentId: env.id, name: 'Web' })
  const web = await inventory.connections.create({
    groupId: group.id,
    name: 'web-01',
    protocol: 'ssh',
    host: '10.0.0.2',
    port: 22,
    authMethod: 'password'
  })
  return { registry, local, web }
}

describe.each(['local', 'remote'] as const)('%s pipeline store', (kind) => {
  it('saves pipelines and secrets, records runs and versions', async () => {
    const { registry, local, web } = await workspace(kind)
    const store = registry.pipelines()
    expect(store.kind).toBe(kind)
    const p = await store.save({ name: 'Deploy', yaml: YAML, triggersEnabled: true })
    expect(await store.list()).toEqual([p])
    await store.setSecret(p.id, 'TOKEN', 's3cr3t')
    expect((await store.get(p.id))?.secretNames).toEqual(['TOKEN'])
    expect(await store.resolveSecrets(p.id, ['TOKEN', 'NOPE'])).toEqual({ TOKEN: 's3cr3t' })

    const run = await store.createRun(p.id, 'manual', DEF, [STEP], { client: 'acme' }, null)
    expect(run.actor).toBeTruthy()
    await store.saveSteps(run.id, [{ ...STEP, status: 'success', exitCode: 0, log: 'hi\n' }])
    expect((await store.finishRun(run.id, 'success', null))?.status).toBe('success')
    const detail = await store.runDetail(run.id)
    expect(detail?.steps[0]).toMatchObject({ status: 'success', log: 'hi\n' })
    expect((await store.listRuns(p.id)).map((r) => r.id)).toEqual([run.id])
    expect((await store.lastRuns()).map((r) => r.id)).toEqual([run.id])

    expect(await store.advancePoll(p.id, 'aaaaaaa')).toEqual({ previous: null, advanced: true })
    expect(await store.advancePoll(p.id, 'aaaaaaa')).toMatchObject({ advanced: false })
    expect(await store.claim(p.id, 'slot-1')).toBe(true)

    const v = await store.versions.create({ connectionId: web.id, label: 'API', path: '/srv/api' })
    const read = await store.versions.record(v.id, {
      ref: 'release-4-12-007',
      sha: 'abc1234',
      branch: null,
      error: null
    })
    expect(read).toMatchObject({ ref: 'release-4-12-007', sha: 'abc1234' })
    expect(read?.checkedAt).toBeTruthy()
    expect(await store.versions.list(web.id)).toEqual([read])

    // An organization keeps nothing of this in the computer's own tables.
    if (kind === 'remote') expect(local.pipelines.list()).toEqual([])
    expect(await store.versions.delete(v.id)).toBe(true)
    expect(await store.delete(p.id)).toBe(true)
    expect(await store.list()).toEqual([])
  })
})
