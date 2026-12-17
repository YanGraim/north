import type {
  AppVersion,
  AppVersionReading,
  CreateAppVersionInput,
  Pipeline,
  PipelineDefinition,
  PipelineRun,
  PipelineRunDetail,
  PipelineRunStatus,
  PipelineRunStep,
  PipelineTrigger
} from '@shared/types'
import type { SqliteDatabase } from '../database/connection'
import { boolToInt, intToBool, newId, nowIso } from './row-utils'

type PipelineRow = {
  id: string
  name: string
  yaml: string
  triggers_enabled: number
  secrets: string
  poll_last_commit: string | null
  created_at: string
  updated_at: string
}

type RunRow = {
  id: string
  pipeline_id: string
  trigger: string
  status: string
  definition: string
  inputs: string
  actor: string | null
  error: string | null
  started_at: string
  finished_at: string | null
}

type StepRow = {
  key: string
  job_id: string
  target: string
  idx: number
  name: string
  status: string
  exit_code: number | null
  started_at: string | null
  finished_at: string | null
  log: string
}

/** Kept per pipeline; older runs (and their logs) are pruned. */
export const PIPELINE_RUNS_KEPT = 50

function secretRefs(raw: string): Record<string, string> {
  try {
    const v: unknown = JSON.parse(raw)
    return v && typeof v === 'object' ? (v as Record<string, string>) : {}
  } catch {
    return {}
  }
}

function mapPipeline(row: PipelineRow): Pipeline {
  return {
    id: row.id,
    name: row.name,
    yaml: row.yaml,
    triggersEnabled: intToBool(row.triggers_enabled),
    secretNames: Object.keys(secretRefs(row.secrets)).sort(),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }
}

function mapRun(row: RunRow): PipelineRun {
  return {
    id: row.id,
    pipelineId: row.pipeline_id,
    trigger: row.trigger as PipelineTrigger,
    status: row.status as PipelineRunStatus,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    error: row.error,
    inputs: secretRefs(row.inputs),
    pendingApproval: null,
    actor: row.actor
  }
}

function mapStep(row: StepRow): PipelineRunStep {
  return {
    key: row.key,
    jobId: row.job_id,
    target: row.target,
    index: row.idx,
    name: row.name,
    status: row.status as PipelineRunStatus,
    exitCode: row.exit_code,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    log: row.log
  }
}

export class PipelinesRepository {
  constructor(private readonly db: SqliteDatabase) {}

  list(): Pipeline[] {
    return (
      this.db.prepare('SELECT * FROM pipelines ORDER BY name COLLATE NOCASE').all() as PipelineRow[]
    ).map(mapPipeline)
  }

  get(id: string): Pipeline | null {
    const row = this.db.prepare('SELECT * FROM pipelines WHERE id = ?').get(id) as
      | PipelineRow
      | undefined
    return row ? mapPipeline(row) : null
  }

  save(input: { id?: string; name: string; yaml: string; triggersEnabled: boolean }): Pipeline {
    const now = nowIso()
    if (input.id && this.get(input.id)) {
      this.db
        .prepare(
          'UPDATE pipelines SET name = ?, yaml = ?, triggers_enabled = ?, updated_at = ? WHERE id = ?'
        )
        .run(input.name, input.yaml, boolToInt(input.triggersEnabled), now, input.id)
      return this.get(input.id) as Pipeline
    }
    const id = newId()
    this.db
      .prepare(
        'INSERT INTO pipelines (id, name, yaml, triggers_enabled, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      )
      .run(id, input.name, input.yaml, boolToInt(input.triggersEnabled), now, now)
    return this.get(id) as Pipeline
  }

  delete(id: string): boolean {
    return this.db.prepare('DELETE FROM pipelines WHERE id = ?').run(id).changes > 0
  }

  secretRefs(id: string): Record<string, string> {
    const row = this.db.prepare('SELECT secrets FROM pipelines WHERE id = ?').get(id) as
      | { secrets: string }
      | undefined
    return row ? secretRefs(row.secrets) : {}
  }

  setSecretRefs(id: string, refs: Record<string, string>): void {
    this.db.prepare('UPDATE pipelines SET secrets = ? WHERE id = ?').run(JSON.stringify(refs), id)
  }

  pollCommit(id: string): string | null {
    const row = this.db.prepare('SELECT poll_last_commit FROM pipelines WHERE id = ?').get(id) as
      | { poll_last_commit: string | null }
      | undefined
    return row?.poll_last_commit ?? null
  }

  setPollCommit(id: string, commit: string): void {
    this.db.prepare('UPDATE pipelines SET poll_last_commit = ? WHERE id = ?').run(commit, id)
  }

  createRun(
    pipelineId: string,
    trigger: PipelineTrigger,
    def: PipelineDefinition,
    steps: PipelineRunStep[],
    inputs: Record<string, string> = {},
    actor: string | null = null
  ): PipelineRun {
    const id = newId()
    const now = nowIso()
    const insertStep = this.db.prepare(
      'INSERT INTO pipeline_run_steps (run_id, key, job_id, target, idx, name, status) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    this.db.transaction(() => {
      this.db
        .prepare(
          "INSERT INTO pipeline_runs (id, pipeline_id, trigger, status, definition, inputs, actor, started_at) VALUES (?, ?, ?, 'running', ?, ?, ?, ?)"
        )
        .run(id, pipelineId, trigger, JSON.stringify(def), JSON.stringify(inputs), actor, now)
      for (const s of steps) insertStep.run(id, s.key, s.jobId, s.target, s.index, s.name, s.status)
      this.db
        .prepare(
          `DELETE FROM pipeline_runs WHERE pipeline_id = ? AND id NOT IN (
             SELECT id FROM pipeline_runs WHERE pipeline_id = ? ORDER BY started_at DESC LIMIT ?)`
        )
        .run(pipelineId, pipelineId, PIPELINE_RUNS_KEPT)
    })()
    return this.getRun(id) as PipelineRun
  }

  finishRun(id: string, status: PipelineRunStatus, error: string | null): PipelineRun | null {
    this.db
      .prepare('UPDATE pipeline_runs SET status = ?, error = ?, finished_at = ? WHERE id = ?')
      .run(status, error, nowIso(), id)
    return this.getRun(id)
  }

  /** Runs left 'running' by a crash or quit become cancelled at startup. */
  closeOrphanRuns(): void {
    const now = nowIso()
    this.db
      .prepare(
        "UPDATE pipeline_run_steps SET status = 'cancelled' WHERE status IN ('running', 'queued') AND run_id IN (SELECT id FROM pipeline_runs WHERE status = 'running')"
      )
      .run()
    this.db
      .prepare(
        "UPDATE pipeline_runs SET status = 'cancelled', finished_at = ? WHERE status = 'running'"
      )
      .run(now)
  }

  saveStep(runId: string, step: PipelineRunStep): void {
    this.db
      .prepare(
        'UPDATE pipeline_run_steps SET status = ?, exit_code = ?, started_at = ?, finished_at = ?, log = ? WHERE run_id = ? AND key = ?'
      )
      .run(step.status, step.exitCode, step.startedAt, step.finishedAt, step.log, runId, step.key)
  }

  getRun(id: string): PipelineRun | null {
    const row = this.db.prepare('SELECT * FROM pipeline_runs WHERE id = ?').get(id) as
      | RunRow
      | undefined
    return row ? mapRun(row) : null
  }

  listRuns(pipelineId: string, limit = PIPELINE_RUNS_KEPT): PipelineRun[] {
    return (
      this.db
        .prepare(
          'SELECT * FROM pipeline_runs WHERE pipeline_id = ? ORDER BY started_at DESC LIMIT ?'
        )
        .all(pipelineId, limit) as RunRow[]
    ).map(mapRun)
  }

  lastRuns(): PipelineRun[] {
    return (
      this.db
        .prepare(
          `SELECT r.* FROM pipeline_runs r
           JOIN (SELECT pipeline_id, MAX(started_at) m FROM pipeline_runs GROUP BY pipeline_id) x
             ON x.pipeline_id = r.pipeline_id AND x.m = r.started_at`
        )
        .all() as RunRow[]
    ).map(mapRun)
  }

  runDetail(id: string): PipelineRunDetail | null {
    const row = this.db.prepare('SELECT * FROM pipeline_runs WHERE id = ?').get(id) as
      | RunRow
      | undefined
    if (!row) return null
    const steps = (
      this.db
        .prepare('SELECT * FROM pipeline_run_steps WHERE run_id = ? ORDER BY job_id, target, idx')
        .all(id) as StepRow[]
    ).map(mapStep)
    return { ...mapRun(row), definition: JSON.parse(row.definition) as PipelineDefinition, steps }
  }

  // --- app versions ---

  listVersions(connectionId?: string): AppVersion[] {
    const rows = (
      connectionId
        ? this.db
            .prepare(
              'SELECT * FROM app_versions WHERE connection_id = ? ORDER BY label COLLATE NOCASE, path'
            )
            .all(connectionId)
        : this.db.prepare('SELECT * FROM app_versions ORDER BY label COLLATE NOCASE, path').all()
    ) as VersionRow[]
    return rows.map(mapVersion)
  }

  getVersion(id: string): AppVersion | null {
    const row = this.db.prepare('SELECT * FROM app_versions WHERE id = ?').get(id) as
      | VersionRow
      | undefined
    return row ? mapVersion(row) : null
  }

  createVersion(input: CreateAppVersionInput): AppVersion {
    const id = newId()
    const res = this.db
      .prepare(
        'INSERT OR IGNORE INTO app_versions (id, connection_id, label, path, created_at) VALUES (?, ?, ?, ?, ?)'
      )
      .run(id, input.connectionId, input.label, input.path, nowIso())
    if (res.changes === 0) throw new Error('Esta pasta já é acompanhada nesta conexão')
    return this.getVersion(id) as AppVersion
  }

  recordVersion(id: string, reading: AppVersionReading, by: string | null): AppVersion | null {
    this.db
      .prepare(
        'UPDATE app_versions SET ref = ?, sha = ?, branch = ?, error = ?, checked_at = ?, checked_by = ? WHERE id = ?'
      )
      .run(reading.ref, reading.sha, reading.branch, reading.error, nowIso(), by, id)
    return this.getVersion(id)
  }

  deleteVersion(id: string): boolean {
    return this.db.prepare('DELETE FROM app_versions WHERE id = ?').run(id).changes > 0
  }
}

type VersionRow = {
  id: string
  connection_id: string
  label: string
  path: string
  ref: string | null
  sha: string | null
  branch: string | null
  error: string | null
  checked_at: string | null
  checked_by: string | null
}

function mapVersion(r: VersionRow): AppVersion {
  return {
    id: r.id,
    connectionId: r.connection_id,
    label: r.label,
    path: r.path,
    ref: r.ref,
    sha: r.sha,
    branch: r.branch,
    error: r.error,
    checkedAt: r.checked_at,
    checkedBy: r.checked_by
  }
}
