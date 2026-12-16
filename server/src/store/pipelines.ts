import { randomUUID } from 'node:crypto'
import type {
  AppVersion,
  AppVersionReading,
  CreateAppVersionInput,
  CreatePipelineRunBody,
  Pipeline,
  PipelineRun,
  PipelineRunDetail,
  PipelineRunStatus,
  PipelineRunStep,
  SavePipelineBody
} from '@shared/types'
import type { Db } from '../db'
import { ApiError } from '../errors'
import { open, seal } from '../secrets/envelope'
import { iso } from './inventory'

type Row = Record<string, unknown>

/** Kept per pipeline; older runs (and their logs) are pruned. */
export const PIPELINE_RUNS_KEPT = 50

const isoOrNull = (v: unknown): string | null => (v == null ? null : iso(v))

const mapPipeline = (r: Row): Pipeline => ({
  id: r.id as string,
  name: r.name as string,
  yaml: r.yaml as string,
  triggersEnabled: Boolean(r.triggers_enabled),
  secretNames: ((r.secret_names as string[] | null) ?? []).filter(Boolean).sort(),
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at)
})

const mapRun = (r: Row): PipelineRun => ({
  id: r.id as string,
  pipelineId: r.pipeline_id as string,
  trigger: r.trigger as PipelineRun['trigger'],
  status: r.status as PipelineRunStatus,
  startedAt: iso(r.started_at),
  finishedAt: isoOrNull(r.finished_at),
  error: (r.error as string | null) ?? null,
  inputs: (r.inputs as Record<string, string>) ?? {},
  pendingApproval: null,
  actor: (r.actor as string | null) ?? null
})

const PIPELINE_SELECT = `SELECT p.*, (SELECT array_agg(s.name) FROM pipeline_secrets s WHERE s.pipeline_id = p.id) AS secret_names FROM pipelines p`

export async function listPipelines(db: Db): Promise<Pipeline[]> {
  const { rows } = await db.query(`${PIPELINE_SELECT} ORDER BY lower(p.name)`)
  return rows.map(mapPipeline)
}

export async function getPipeline(db: Db, id: string): Promise<Pipeline | null> {
  const { rows } = await db.query(`${PIPELINE_SELECT} WHERE p.id = $1`, [id])
  return rows[0] ? mapPipeline(rows[0]) : null
}

export async function createPipeline(db: Db, input: SavePipelineBody): Promise<Pipeline> {
  const id = randomUUID()
  await db.query(
    'INSERT INTO pipelines (id, name, yaml, triggers_enabled) VALUES ($1, $2, $3, $4)',
    [id, input.name, input.yaml, input.triggersEnabled]
  )
  return (await getPipeline(db, id)) as Pipeline
}

export async function updatePipeline(
  db: Db,
  id: string,
  input: SavePipelineBody
): Promise<Pipeline | null> {
  const { rows: changed } = await db.query(
    'UPDATE pipelines SET name = $2, yaml = $3, triggers_enabled = $4, updated_at = now() WHERE id = $1 RETURNING id',
    [id, input.name, input.yaml, input.triggersEnabled]
  )
  return changed.length ? getPipeline(db, id) : null
}

export async function deletePipeline(db: Db, id: string): Promise<boolean> {
  const { rows: changed } = await db.query('DELETE FROM pipelines WHERE id = $1 RETURNING id', [id])
  return changed.length > 0
}

function requireKey(masterKey: Buffer | null): Buffer {
  if (!masterKey) {
    throw new ApiError(
      'secrets_unavailable',
      'This North Server has no master key, so it cannot store secrets. Ask the operator to set NORTH_MASTER_KEY.'
    )
  }
  return masterKey
}

/** The pipeline id and name bind each ciphertext to its slot. */
const aad = (pipelineId: string, name: string): string => `pipeline:${pipelineId}:${name}`

/** Empty value deletes it. */
export async function setPipelineSecret(
  db: Db,
  masterKey: Buffer | null,
  pipelineId: string,
  name: string,
  value: string
): Promise<void> {
  if (value === '') {
    await db.query('DELETE FROM pipeline_secrets WHERE pipeline_id = $1 AND name = $2', [
      pipelineId,
      name
    ])
    return
  }
  const sealed = seal(requireKey(masterKey), value, aad(pipelineId, name))
  await db.query(
    `INSERT INTO pipeline_secrets (pipeline_id, name, wrapped_key, ciphertext) VALUES ($1, $2, $3, $4)
     ON CONFLICT (pipeline_id, name) DO UPDATE SET wrapped_key = $3, ciphertext = $4, updated_at = now()`,
    [pipelineId, name, sealed.wrappedKey, sealed.ciphertext]
  )
}

export async function readPipelineSecrets(
  db: Db,
  masterKey: Buffer | null,
  pipelineId: string,
  names: string[]
): Promise<Record<string, string>> {
  if (names.length === 0) return {}
  const key = requireKey(masterKey)
  const { rows } = await db.query<{ name: string; wrapped_key: string; ciphertext: string }>(
    'SELECT name, wrapped_key, ciphertext FROM pipeline_secrets WHERE pipeline_id = $1 AND name = ANY($2)',
    [pipelineId, names]
  )
  const out: Record<string, string> = {}
  for (const r of rows) {
    out[r.name] = open(
      key,
      { wrappedKey: r.wrapped_key, ciphertext: r.ciphertext },
      aad(pipelineId, r.name)
    )
  }
  return out
}

/** Records the branch head. `advanced` is true only for the one caller that moved it. */
export async function advancePoll(
  db: Db,
  pipelineId: string,
  commit: string
): Promise<{ previous: string | null; advanced: boolean }> {
  return db.transaction(async (tx) => {
    const { rows } = await tx.query<{ poll_last_commit: string | null }>(
      'SELECT poll_last_commit FROM pipelines WHERE id = $1 FOR UPDATE',
      [pipelineId]
    )
    const previous = rows[0]?.poll_last_commit ?? null
    if (!rows[0] || previous === commit) return { previous, advanced: false }
    await tx.query('UPDATE pipelines SET poll_last_commit = $2 WHERE id = $1', [pipelineId, commit])
    return { previous, advanced: true }
  })
}

/** First desktop to claim a trigger slot runs it. */
export async function claimTrigger(
  db: Db,
  pipelineId: string,
  slot: string,
  userId: string
): Promise<boolean> {
  const { rows: changed } = await db.query(
    'INSERT INTO pipeline_trigger_claims (pipeline_id, slot, user_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING slot',
    [pipelineId, slot, userId]
  )
  await db.query("DELETE FROM pipeline_trigger_claims WHERE claimed_at < now() - interval '2 days'")
  return changed.length > 0
}

export async function createRun(
  db: Db,
  userId: string,
  actor: string | null,
  body: CreatePipelineRunBody
): Promise<PipelineRun> {
  const id = randomUUID()
  await db.transaction(async (tx) => {
    await tx.query(
      `INSERT INTO pipeline_runs (id, pipeline_id, user_id, trigger, status, definition, inputs, steps, actor)
       VALUES ($1, $2, $3, $4, 'running', $5, $6, $7, $8)`,
      [
        id,
        body.pipelineId,
        userId,
        body.trigger,
        JSON.stringify(body.definition),
        JSON.stringify(body.inputs),
        JSON.stringify(body.steps),
        actor
      ]
    )
    await tx.query(
      `DELETE FROM pipeline_runs WHERE pipeline_id = $1 AND id NOT IN (
         SELECT id FROM pipeline_runs WHERE pipeline_id = $1 ORDER BY started_at DESC LIMIT $2)`,
      [body.pipelineId, PIPELINE_RUNS_KEPT]
    )
  })
  return (await getRun(db, id)) as PipelineRun
}

/** The user that started a run; only they write its progress. */
export async function runOwner(
  db: Db,
  id: string
): Promise<{ userId: string | null; pipelineId: string } | null> {
  const { rows } = await db.query<{ user_id: string | null; pipeline_id: string }>(
    'SELECT user_id, pipeline_id FROM pipeline_runs WHERE id = $1',
    [id]
  )
  return rows[0] ? { userId: rows[0].user_id, pipelineId: rows[0].pipeline_id } : null
}

/** Merges steps by key into the stored list. */
export async function saveSteps(db: Db, id: string, steps: PipelineRunStep[]): Promise<void> {
  await db.transaction(async (tx) => {
    const { rows } = await tx.query<{ steps: PipelineRunStep[] }>(
      'SELECT steps FROM pipeline_runs WHERE id = $1 FOR UPDATE',
      [id]
    )
    if (!rows[0]) return
    const byKey = new Map(rows[0].steps.map((s) => [s.key, s]))
    for (const s of steps) byKey.set(s.key, s)
    await tx.query('UPDATE pipeline_runs SET steps = $2 WHERE id = $1', [
      id,
      JSON.stringify([...byKey.values()])
    ])
  })
}

export async function finishRun(
  db: Db,
  id: string,
  status: PipelineRunStatus,
  error: string | null
): Promise<PipelineRun | null> {
  await db.query(
    'UPDATE pipeline_runs SET status = $2, error = $3, finished_at = now() WHERE id = $1',
    [id, status, error]
  )
  return getRun(db, id)
}

export async function getRun(db: Db, id: string): Promise<PipelineRun | null> {
  const { rows } = await db.query('SELECT * FROM pipeline_runs WHERE id = $1', [id])
  return rows[0] ? mapRun(rows[0]) : null
}

export async function runDetail(db: Db, id: string): Promise<PipelineRunDetail | null> {
  const { rows } = await db.query('SELECT * FROM pipeline_runs WHERE id = $1', [id])
  const r = rows[0]
  if (!r) return null
  const steps = [...(r.steps as PipelineRunStep[])].sort(
    (a, b) =>
      a.jobId.localeCompare(b.jobId) || a.target.localeCompare(b.target) || a.index - b.index
  )
  return { ...mapRun(r), definition: r.definition as PipelineRunDetail['definition'], steps }
}

export async function listRuns(db: Db, pipelineId: string): Promise<PipelineRun[]> {
  const { rows } = await db.query(
    'SELECT * FROM pipeline_runs WHERE pipeline_id = $1 ORDER BY started_at DESC LIMIT $2',
    [pipelineId, PIPELINE_RUNS_KEPT]
  )
  return rows.map(mapRun)
}

export async function lastRuns(db: Db): Promise<PipelineRun[]> {
  const { rows } = await db.query(
    'SELECT DISTINCT ON (pipeline_id) * FROM pipeline_runs ORDER BY pipeline_id, started_at DESC'
  )
  return rows.map(mapRun)
}

// --- app versions (which tag each server runs) ---

const mapVersion = (r: Row): AppVersion => ({
  id: r.id as string,
  connectionId: r.connection_id as string,
  label: r.label as string,
  path: r.path as string,
  ref: (r.ref as string | null) ?? null,
  sha: (r.sha as string | null) ?? null,
  branch: (r.branch as string | null) ?? null,
  error: (r.error as string | null) ?? null,
  checkedAt: isoOrNull(r.checked_at),
  checkedBy: (r.checked_by as string | null) ?? null
})

export async function listVersions(db: Db, connectionId?: string): Promise<AppVersion[]> {
  const { rows } = connectionId
    ? await db.query(
        'SELECT * FROM app_versions WHERE connection_id = $1 ORDER BY lower(label), path',
        [connectionId]
      )
    : await db.query('SELECT * FROM app_versions ORDER BY lower(label), path')
  return rows.map(mapVersion)
}

export async function getVersion(db: Db, id: string): Promise<AppVersion | null> {
  const { rows } = await db.query('SELECT * FROM app_versions WHERE id = $1', [id])
  return rows[0] ? mapVersion(rows[0]) : null
}

export async function createVersion(db: Db, input: CreateAppVersionInput): Promise<AppVersion> {
  const id = randomUUID()
  const { rows: changed } = await db.query(
    'INSERT INTO app_versions (id, connection_id, label, path) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING RETURNING id',
    [id, input.connectionId, input.label, input.path]
  )
  if (changed.length === 0)
    throw new ApiError('conflict', 'This folder is already watched on this connection')
  return (await getVersion(db, id)) as AppVersion
}

export async function recordVersion(
  db: Db,
  id: string,
  reading: AppVersionReading,
  by: string
): Promise<AppVersion | null> {
  await db.query(
    'UPDATE app_versions SET ref = $2, sha = $3, branch = $4, error = $5, checked_at = now(), checked_by = $6 WHERE id = $1',
    [id, reading.ref, reading.sha, reading.branch, reading.error, by]
  )
  return getVersion(db, id)
}

export async function deleteVersion(db: Db, id: string): Promise<boolean> {
  const { rows: changed } = await db.query('DELETE FROM app_versions WHERE id = $1 RETURNING id', [
    id
  ])
  return changed.length > 0
}
