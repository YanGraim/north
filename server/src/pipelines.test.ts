import type { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, it } from 'vitest'
import { createTestApp, login } from './test-utils'

/** REC-029: the organization's pipelines, their secrets, runs and who ran them. */

type Headers = { authorization: string }
type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

let app: FastifyInstance
let admin: Headers
let bia: Headers
let biaId: string

const call = (headers: Headers, method: Method, url: string, payload?: unknown) =>
  app.inject({ method, url, headers, payload: payload as object })

const body = async (headers: Headers, method: Method, url: string, payload?: unknown) => {
  const res = await call(headers, method, url, payload)
  if (res.statusCode >= 300) throw new Error(`${method} ${url} → ${res.statusCode} ${res.body}`)
  return res.statusCode === 204 ? null : res.json()
}

const YAML =
  'name: Deploy\njobs:\n  a:\n    runs-on: web\n    steps:\n      - run: echo ${{ secrets.TOKEN }}\n'
const STEP = {
  key: 'a::web::0',
  jobId: 'a',
  target: 'web',
  index: 0,
  name: 'echo',
  status: 'queued',
  exitCode: null,
  startedAt: null,
  finishedAt: null,
  log: ''
}

beforeEach(async () => {
  ;({ app } = await createTestApp())
  ;({ auth: admin } = await login(app, 'ana@acme.com'))
  const member = await login(app, 'bia@acme.com')
  bia = member.auth
  biaId = (await body(bia, 'GET', '/api/v1/me')).id
})

async function pipeline() {
  return body(admin, 'POST', '/api/v1/pipelines', {
    name: 'Deploy',
    yaml: YAML,
    triggersEnabled: true
  })
}

describe('pipelines', () => {
  it('admins edit; members list and read', async () => {
    const p = await pipeline()
    expect(p).toMatchObject({ name: 'Deploy', triggersEnabled: true, secretNames: [] })
    expect(
      (
        await call(bia, 'POST', '/api/v1/pipelines', {
          name: 'x',
          yaml: YAML,
          triggersEnabled: false
        })
      ).statusCode
    ).toBe(403)
    expect(
      (
        await call(bia, 'PATCH', `/api/v1/pipelines/${p.id}`, {
          name: 'x',
          yaml: YAML,
          triggersEnabled: false
        })
      ).statusCode
    ).toBe(403)
    expect((await body(bia, 'GET', '/api/v1/pipelines')).map((x: { id: string }) => x.id)).toEqual([
      p.id
    ])
    const renamed = await body(admin, 'PATCH', `/api/v1/pipelines/${p.id}`, {
      name: 'Deploy 2',
      yaml: YAML,
      triggersEnabled: false
    })
    expect(renamed).toMatchObject({ name: 'Deploy 2', triggersEnabled: false })
  })

  it('seals secrets, hands them only to a run and audits the read', async () => {
    const p = await pipeline()
    expect(
      (await call(bia, 'PUT', `/api/v1/pipelines/${p.id}/secrets/TOKEN`, { value: 's3cr3t' }))
        .statusCode
    ).toBe(403)
    await body(admin, 'PUT', `/api/v1/pipelines/${p.id}/secrets/TOKEN`, { value: 's3cr3t' })
    expect((await body(bia, 'GET', `/api/v1/pipelines/${p.id}`)).secretNames).toEqual(['TOKEN'])
    // Listing never carries values.
    expect(JSON.stringify(await body(bia, 'GET', '/api/v1/pipelines'))).not.toContain('s3cr3t')
    const { values } = await body(bia, 'POST', `/api/v1/pipelines/${p.id}/secrets/resolve`, {
      names: ['TOKEN', 'NOPE']
    })
    expect(values).toEqual({ TOKEN: 's3cr3t' })
    const audit = await body(admin, 'GET', '/api/v1/audit')
    const list = (audit.events ?? audit) as { action: string; userEmail: string }[]
    expect(
      list.some((e) => e.action === 'pipeline.secret.read' && e.userEmail === 'bia@acme.com')
    ).toBe(true)
    await body(admin, 'PUT', `/api/v1/pipelines/${p.id}/secrets/TOKEN`, { value: '' })
    expect((await body(bia, 'GET', `/api/v1/pipelines/${p.id}`)).secretNames).toEqual([])
  })

  it('records runs with who ran them; only the runner writes progress', async () => {
    const p = await pipeline()
    const run = await body(bia, 'POST', '/api/v1/pipeline-runs', {
      pipelineId: p.id,
      trigger: 'manual',
      definition: { name: 'Deploy' },
      inputs: { client: 'acme' },
      steps: [STEP]
    })
    expect(run).toMatchObject({
      status: 'running',
      actor: expect.any(String),
      inputs: { client: 'acme' }
    })
    const me = await body(bia, 'GET', '/api/v1/me')
    expect(run.actor).toBe(me.name)
    const done = { ...STEP, status: 'success', exitCode: 0, log: 'ok\n' }
    expect(
      (await call(admin, 'PUT', `/api/v1/pipeline-runs/${run.id}/steps`, { steps: [done] }))
        .statusCode
    ).toBe(403)
    await body(bia, 'PUT', `/api/v1/pipeline-runs/${run.id}/steps`, { steps: [done] })
    const finished = await body(bia, 'POST', `/api/v1/pipeline-runs/${run.id}/finish`, {
      status: 'success',
      error: null
    })
    expect(finished.status).toBe('success')
    const detail = await body(admin, 'GET', `/api/v1/pipeline-runs/${run.id}`)
    expect(detail.steps).toEqual([done])
    expect(await body(admin, 'GET', `/api/v1/pipelines/${p.id}/runs`)).toHaveLength(1)
    expect((await body(admin, 'GET', '/api/v1/pipeline-runs/last'))[0].id).toBe(run.id)

    const poll = await body(bia, 'POST', '/api/v1/pipeline-runs', {
      pipelineId: p.id,
      trigger: 'poll',
      definition: {},
      steps: [],
      actor: 'Yan (abc1234)'
    })
    expect(poll.actor).toBe(`Yan (abc1234) · ${me.name}`)
  })

  it('lets one desktop take each poll commit and schedule slot', async () => {
    const p = await pipeline()
    expect(
      await body(bia, 'POST', `/api/v1/pipelines/${p.id}/poll`, { commit: 'aaaaaaa' })
    ).toEqual({ previous: null, advanced: true })
    expect(
      await body(admin, 'POST', `/api/v1/pipelines/${p.id}/poll`, { commit: 'aaaaaaa' })
    ).toEqual({ previous: 'aaaaaaa', advanced: false })
    expect(
      await body(admin, 'POST', `/api/v1/pipelines/${p.id}/poll`, { commit: 'bbbbbbb' })
    ).toEqual({ previous: 'aaaaaaa', advanced: true })
    expect(
      await body(bia, 'POST', `/api/v1/pipelines/${p.id}/claims`, { slot: '2026-12-16T10:00' })
    ).toEqual({ claimed: true })
    expect(
      await body(admin, 'POST', `/api/v1/pipelines/${p.id}/claims`, { slot: '2026-12-16T10:00' })
    ).toEqual({ claimed: false })
  })
})

describe('app versions', () => {
  async function tree() {
    const client = await body(admin, 'POST', '/api/v1/clients', { name: 'Acme' })
    const env = await body(admin, 'POST', '/api/v1/environments', {
      clientId: client.id,
      name: 'Prod'
    })
    const group = await body(admin, 'POST', '/api/v1/groups', {
      environmentId: env.id,
      name: 'Web'
    })
    const web = await body(admin, 'POST', '/api/v1/connections', {
      groupId: group.id,
      name: 'web-01',
      protocol: 'ssh',
      host: '10.0.0.2',
      port: 22,
      authMethod: 'password'
    })
    return { group, web }
  }

  it('follows the connection: viewers read and record, editors add', async () => {
    const { group, web } = await tree()
    const v = await body(admin, 'POST', '/api/v1/app-versions', {
      connectionId: web.id,
      label: 'API',
      path: '/var/www/html/wms-api'
    })
    expect(
      (
        await call(admin, 'POST', '/api/v1/app-versions', {
          connectionId: web.id,
          label: 'API',
          path: '/var/www/html/wms-api'
        })
      ).statusCode
    ).toBe(409)
    // Bia sees nothing until she gets the group.
    expect(await body(bia, 'GET', '/api/v1/app-versions')).toEqual([])
    expect(
      (
        await call(bia, 'PUT', `/api/v1/app-versions/${v.id}/reading`, {
          ref: 'x',
          sha: 'y',
          branch: null,
          error: null
        })
      ).statusCode
    ).toBe(404)
    await body(admin, 'PUT', '/api/v1/admin/grants', {
      userId: biaId,
      scopeType: 'group',
      scopeId: group.id,
      role: 'viewer'
    })
    const read = await body(bia, 'PUT', `/api/v1/app-versions/${v.id}/reading`, {
      ref: 'release-4-12-007',
      sha: 'abc1234',
      branch: null,
      error: null
    })
    expect(read).toMatchObject({
      ref: 'release-4-12-007',
      sha: 'abc1234',
      checkedBy: expect.any(String)
    })
    expect(read.checkedAt).not.toBeNull()
    expect(await body(admin, 'GET', `/api/v1/app-versions?connectionId=${web.id}`)).toEqual([read])
    expect((await call(bia, 'DELETE', `/api/v1/app-versions/${v.id}`)).statusCode).toBe(403)
    expect(
      (
        await call(bia, 'POST', '/api/v1/app-versions', {
          connectionId: web.id,
          label: 'Front',
          path: '/srv/front'
        })
      ).statusCode
    ).toBeGreaterThanOrEqual(403)
    await body(admin, 'DELETE', `/api/v1/app-versions/${v.id}`)
    expect(await body(admin, 'GET', '/api/v1/app-versions')).toEqual([])
  })
})
