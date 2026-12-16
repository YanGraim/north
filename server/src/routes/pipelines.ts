import {
  AppVersionReadingSchema,
  CreateAppVersionInputSchema,
  CreatePipelineRunBodySchema,
  FinishPipelineRunBodySchema,
  IdSchema,
  PipelineRunStepsBodySchema,
  SavePipelineBodySchema
} from '@shared/types'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import { loadAccess } from '../access'
import type { Db } from '../db'
import { forbidden, notFound, orNotFound } from '../errors'
import { recordAudit } from '../store/audit'
import * as store from '../store/pipelines'

const IdParams = z.object({ id: IdSchema })
const id = (request: FastifyRequest): string => IdParams.parse(request.params).id
const SecretParams = z.object({ id: IdSchema, name: z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*$/) })
const SecretBody = z.object({ value: z.string().max(64 * 1024) })
const ResolveBody = z.object({ names: z.array(z.string().max(100)).max(100) })
const PollBody = z.object({ commit: z.string().regex(/^[0-9a-f]{7,64}$/) })
const ClaimBody = z.object({ slot: z.string().min(1).max(100) })
const VersionsQuery = z.object({ connectionId: IdSchema.optional() })

/**
 * Pipelines of an organization (REC-029). The server keeps the YAML, the
 * secrets (sealed), the run history and who ran; each run executes on the
 * computer of whoever started it, through that person's VPN and access.
 * Admins edit pipelines and secrets; every member can run them, and a run
 * only reaches the connections that member can see.
 */
export function registerPipelineRoutes(
  app: FastifyInstance,
  db: Db,
  masterKey: Buffer | null
): void {
  const v1 = '/api/v1'

  async function admin(req: FastifyRequest): Promise<void> {
    if (!(await loadAccess(db, req.user)).isAdmin) {
      throw forbidden('Only admins can change pipelines')
    }
  }
  async function pipeline(req: FastifyRequest) {
    return orNotFound(await store.getPipeline(db, id(req)), 'Pipeline')
  }

  app.get(`${v1}/pipelines`, async () => store.listPipelines(db))
  app.get(`${v1}/pipelines/:id`, async (req) => pipeline(req))
  app.post(`${v1}/pipelines`, async (req, reply) => {
    await admin(req)
    const body = SavePipelineBodySchema.parse(req.body)
    return reply.status(201).send(await store.createPipeline(db, body))
  })
  app.patch(`${v1}/pipelines/:id`, async (req) => {
    await admin(req)
    const body = SavePipelineBodySchema.parse(req.body)
    return orNotFound(await store.updatePipeline(db, id(req), body), 'Pipeline')
  })
  app.delete(`${v1}/pipelines/:id`, async (req, reply) => {
    await admin(req)
    if (!(await store.deletePipeline(db, id(req)))) throw notFound('Pipeline')
    return reply.status(204).send()
  })

  app.put(`${v1}/pipelines/:id/secrets/:name`, async (req, reply) => {
    await admin(req)
    const params = SecretParams.parse(req.params)
    const { value } = SecretBody.parse(req.body)
    const p = orNotFound(await store.getPipeline(db, params.id), 'Pipeline')
    await store.setPipelineSecret(db, masterKey, p.id, params.name, value)
    await recordAudit(
      db,
      req.user,
      'pipeline.secret.write',
      { type: 'pipeline', id: p.id, name: p.name },
      { secret: params.name, deleted: value === '' }
    )
    return reply.status(204).send()
  })

  // Values leave only for a run that is starting; every read is audited.
  app.post(`${v1}/pipelines/:id/secrets/resolve`, async (req) => {
    const p = await pipeline(req)
    const { names } = ResolveBody.parse(req.body)
    const values = await store.readPipelineSecrets(db, masterKey, p.id, names)
    await recordAudit(
      db,
      req.user,
      'pipeline.secret.read',
      { type: 'pipeline', id: p.id, name: p.name },
      { secrets: Object.keys(values).sort() }
    )
    return { values }
  })

  app.post(`${v1}/pipelines/:id/poll`, async (req) => {
    const p = await pipeline(req)
    return store.advancePoll(db, p.id, PollBody.parse(req.body).commit)
  })
  app.post(`${v1}/pipelines/:id/claims`, async (req) => {
    const p = await pipeline(req)
    return {
      claimed: await store.claimTrigger(db, p.id, ClaimBody.parse(req.body).slot, req.user.id)
    }
  })

  app.get(`${v1}/pipelines/:id/runs`, async (req) => store.listRuns(db, (await pipeline(req)).id))
  app.get(`${v1}/pipeline-runs/last`, async () => store.lastRuns(db))
  app.get(`${v1}/pipeline-runs/:id`, async (req) =>
    orNotFound(await store.runDetail(db, id(req)), 'Run')
  )
  app.post(`${v1}/pipeline-runs`, async (req, reply) => {
    const body = CreatePipelineRunBodySchema.parse(req.body)
    orNotFound(await store.getPipeline(db, body.pipelineId), 'Pipeline')
    // A person who clicks Run is the signed-in user; a commit keeps its author, run by this user.
    const actor =
      body.trigger === 'manual'
        ? req.user.name
        : body.actor
          ? `${body.actor} · ${req.user.name}`
          : req.user.name
    return reply.status(201).send(await store.createRun(db, req.user.id, actor, body))
  })

  async function ownRun(req: FastifyRequest): Promise<void> {
    const owner = orNotFound(await store.runOwner(db, id(req)), 'Run')
    if (owner.userId !== req.user.id) throw forbidden('Only who started this run can update it')
  }
  app.put(`${v1}/pipeline-runs/:id/steps`, async (req, reply) => {
    await ownRun(req)
    await store.saveSteps(db, id(req), PipelineRunStepsBodySchema.parse(req.body).steps)
    return reply.status(204).send()
  })
  app.post(`${v1}/pipeline-runs/:id/finish`, async (req) => {
    await ownRun(req)
    const body = FinishPipelineRunBodySchema.parse(req.body)
    return orNotFound(await store.finishRun(db, id(req), body.status, body.error), 'Run')
  })

  // --- which tag each server runs (seen by whoever can see the connection) ---

  app.get(`${v1}/app-versions`, async (req) => {
    const view = await loadAccess(db, req.user)
    const { connectionId } = VersionsQuery.parse(req.query)
    if (connectionId) view.requireConnection(connectionId, 'read')
    const rows = await store.listVersions(db, connectionId)
    return rows.filter((v) => view.canRead('connection', v.connectionId))
  })
  app.post(`${v1}/app-versions`, async (req, reply) => {
    const input = CreateAppVersionInputSchema.parse(req.body)
    ;(await loadAccess(db, req.user)).requireConnection(input.connectionId, 'write')
    return reply.status(201).send(await store.createVersion(db, input))
  })
  async function version(req: FastifyRequest, need: 'read' | 'write') {
    const v = orNotFound(await store.getVersion(db, id(req)), 'Version')
    ;(await loadAccess(db, req.user)).requireConnection(v.connectionId, need, 'Version')
    return v
  }
  // Anyone who can open the connection records what they read on it.
  app.put(`${v1}/app-versions/:id/reading`, async (req) => {
    await version(req, 'read')
    const reading = AppVersionReadingSchema.parse(req.body)
    return orNotFound(await store.recordVersion(db, id(req), reading, req.user.name), 'Version')
  })
  app.delete(`${v1}/app-versions/:id`, async (req, reply) => {
    await version(req, 'write')
    if (!(await store.deleteVersion(db, id(req)))) throw notFound('Version')
    return reply.status(204).send()
  })
}
