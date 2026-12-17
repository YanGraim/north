import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  isNewerServerVersion,
  ServerUpdateStateSchema,
  type ServerUpdateStatus,
  ServerUpdateStepSchema,
  StartServerUpdateBodySchema
} from '@shared/types'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { Db } from '../db'
import { ApiError, forbidden } from '../errors'
import { recordAudit } from '../store/audit'

/**
 * Automatic update (ADR 0025). The API never touches Docker: it drops a
 * request file in a folder shared with the `north-updater` container, which
 * holds the Docker socket, does the backup/pull/restart and writes back its
 * status (and a heartbeat) in the same folder.
 */
export type ServerUpdateOptions = {
  /** Folder shared with the updater; null = automatic update not set up. */
  dir: string | null
  current: string
  /** Latest North release (`X.Y.Z`), or null when unknown. */
  latest: () => Promise<string | null>
  now?: () => number
}

const HEARTBEAT_MS = 3 * 60_000

const UpdaterFileSchema = z.object({
  state: ServerUpdateStateSchema.catch('idle'),
  step: ServerUpdateStepSchema.nullable().catch(null),
  target: z.string().nullable().catch(null),
  message: z.string().nullable().catch(null),
  at: z.string().nullable().catch(null),
  heartbeat: z.string().nullable().catch(null)
})

/** Latest release tag from GitHub, cached for an hour (and for 10 min after an error). */
export function githubLatestRelease(
  repo: string,
  fetcher: typeof fetch = fetch,
  now: () => number = Date.now
): () => Promise<string | null> {
  let cached: { value: string | null; until: number } | null = null
  return async () => {
    if (cached && cached.until > now()) return cached.value
    try {
      const res = await fetcher(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { accept: 'application/vnd.github+json', 'user-agent': 'north-server' },
        signal: AbortSignal.timeout(8000)
      })
      if (!res.ok) throw new Error(String(res.status))
      const tag = String(((await res.json()) as { tag_name?: unknown }).tag_name ?? '')
      const value = /^v?\d+\.\d+\.\d+$/.test(tag) ? tag.replace(/^v/, '') : null
      cached = { value, until: now() + 3600_000 }
    } catch {
      cached = { value: cached?.value ?? null, until: now() + 600_000 }
    }
    return cached.value
  }
}

export async function readUpdateStatus(opts: ServerUpdateOptions): Promise<ServerUpdateStatus> {
  const now = opts.now ?? Date.now
  let file: z.infer<typeof UpdaterFileSchema> | null = null
  if (opts.dir) {
    try {
      file = UpdaterFileSchema.parse(
        JSON.parse(await readFile(join(opts.dir, 'status.json'), 'utf8'))
      )
    } catch {
      file = null
    }
  }
  const beat = file?.heartbeat ? Date.parse(file.heartbeat) : Number.NaN
  const latest = await opts.latest()
  return {
    current: opts.current,
    latest,
    available: latest != null && isNewerServerVersion(latest, opts.current),
    updater: Number.isFinite(beat) && now() - beat < HEARTBEAT_MS,
    state: file?.state ?? 'idle',
    step: file?.step ?? null,
    target: file?.target ?? null,
    message: file?.message ?? null,
    at: file?.at ?? null
  }
}

export function registerServerUpdateRoutes(
  app: FastifyInstance,
  db: Db,
  opts: ServerUpdateOptions
): void {
  const admin = (req: FastifyRequest) => {
    if (req.user.role !== 'admin') throw forbidden('Only admins can update the server')
  }

  app.get('/api/v1/admin/server-update', async (req) => {
    admin(req)
    return readUpdateStatus(opts)
  })

  app.post('/api/v1/admin/server-update', async (req, reply) => {
    admin(req)
    const { version } = StartServerUpdateBodySchema.parse(req.body)
    const status = await readUpdateStatus(opts)
    if (!opts.dir || !status.updater) {
      throw new ApiError('conflict', 'Automatic update is not set up on this server')
    }
    if (status.state === 'running') {
      throw new ApiError('conflict', 'An update is already running')
    }
    // Only the published latest release, never an arbitrary tag.
    if (version !== status.latest || !status.available) {
      throw new ApiError('validation', 'Only the latest release can be installed')
    }
    await mkdir(opts.dir, { recursive: true })
    const tmp = join(opts.dir, `.request-${process.pid}.json`)
    await writeFile(
      tmp,
      JSON.stringify({ version, by: req.user.email, at: new Date().toISOString() })
    )
    await rename(tmp, join(opts.dir, 'request.json'))
    await recordAudit(db, req.user, 'server.update', null, { from: opts.current, to: version })
    reply.code(202)
    return { ok: true }
  })
}
