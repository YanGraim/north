import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { githubLatestRelease } from './routes/server-update'
import { createTestApp, login } from './test-utils'

async function setup(opts: { latest?: string | null; heartbeat?: boolean } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'north-updates-'))
  if (opts.heartbeat !== false) {
    await writeFile(
      join(dir, 'status.json'),
      JSON.stringify({ state: 'idle', heartbeat: new Date().toISOString() })
    )
  }
  const { app } = await createTestApp({
    updatesDir: dir,
    latestRelease: async () => (opts.latest === undefined ? '9.9.9' : opts.latest)
  })
  const admin = (await login(app, 'ana@acme.com')).auth
  const member = (await login(app, 'bia@acme.com')).auth
  return { app, dir, admin, member }
}

describe('server update', () => {
  it('shows admins the current and latest versions and whether the updater is up', async () => {
    const { app, admin, member } = await setup()
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/server-update',
      headers: admin
    })
    expect(res.json()).toMatchObject({
      latest: '9.9.9',
      available: true,
      updater: true,
      state: 'idle'
    })
    const denied = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/server-update',
      headers: member
    })
    expect(denied.statusCode).toBe(403)
  })

  it('writes a request for the latest release only and audits it', async () => {
    const { app, dir, admin, member } = await setup()
    const post = (headers: Record<string, string>, version: string) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/admin/server-update',
        headers,
        payload: { version }
      })
    expect((await post(member, '9.9.9')).statusCode).toBe(403)
    expect((await post(admin, '9.9.8')).statusCode).toBe(400)
    expect((await post(admin, '9.9.9; rm -rf /')).statusCode).toBe(400)
    expect((await post(admin, '9.9.9')).statusCode).toBe(202)
    expect(JSON.parse(await readFile(join(dir, 'request.json'), 'utf8'))).toMatchObject({
      version: '9.9.9',
      by: 'ana@acme.com'
    })
    const audit = await app.inject({ method: 'GET', url: '/api/v1/audit?limit=5', headers: admin })
    expect(JSON.stringify(audit.json())).toContain('server.update')
  })

  it('refuses when the updater is not running or an update is under way', async () => {
    const off = await setup({ heartbeat: false })
    const r1 = await off.app.inject({
      method: 'POST',
      url: '/api/v1/admin/server-update',
      headers: off.admin,
      payload: { version: '9.9.9' }
    })
    expect(r1.statusCode).toBe(409)
    const busy = await setup()
    await writeFile(
      join(busy.dir, 'status.json'),
      JSON.stringify({ state: 'running', step: 'download', heartbeat: new Date().toISOString() })
    )
    const r2 = await busy.app.inject({
      method: 'POST',
      url: '/api/v1/admin/server-update',
      headers: busy.admin,
      payload: { version: '9.9.9' }
    })
    expect(r2.statusCode).toBe(409)
  })

  it('reads the latest GitHub release and caches it', async () => {
    let calls = 0
    const latest = githubLatestRelease('o/r', (async () => {
      calls++
      return new Response(JSON.stringify({ tag_name: 'v0.1.66' }))
    }) as typeof fetch)
    expect(await latest()).toBe('0.1.66')
    expect(await latest()).toBe('0.1.66')
    expect(calls).toBe(1)
  })
})
