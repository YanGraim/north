import { randomUUID } from 'node:crypto'
import { cronMatches, parseCron } from '@shared/lib/cron'
import {
  parsePipelineYaml,
  resolvePipelineInputs,
  withResolvedTargets
} from '@shared/lib/pipeline-yaml'
import { shellQuote } from '@shared/lib/shell-quote'
import type {
  Connection,
  Pipeline,
  PipelineActivity,
  PipelineApprovalEdit,
  PipelineDefinition,
  PipelineRun,
  PipelineRunEvent,
  PipelineRunStep,
  PipelineTrigger,
  SavePipelineInput,
  SetPipelineSecretInput
} from '@shared/types'
import type { PipelineStore } from '../../workspaces/pipeline-store'
import type { RemoteExecSession } from '../workflows/remote-exec-service'
import { type ConnectionCredentials, pipelineAuthScript } from './pipeline-auth'
import { PipelineRunner } from './pipeline-runner'

export type PipelineTargetOpener = {
  /** Connections of the active workspace, to resolve `runs-on` by name or id. */
  connections: () => Promise<Connection[]>
  /** Opens an exec session behind the connection's VPN; release with the lease. */
  open: (connection: Connection, leaseId: string) => Promise<RemoteExecSession>
  releaseVpn: (leaseId: string) => void
}

export type PipelineServiceDeps = {
  /** The active workspace's pipelines: SQLite + vault, or the North Server. */
  store: () => PipelineStore
  targets: PipelineTargetOpener
  emit: (runId: string, pipelineId: string, event: PipelineRunEvent) => void
  notify?: (pipelineName: string, run: PipelineRun) => void
  notifyApproval?: (pipelineName: string, jobName: string, message: string) => void
  now?: () => Date
  /** The connection's workflow credentials (sudo, Git key, Git user/password) for `auth`. */
  credentials?: (connectionId: string) => Promise<ConnectionCredentials>
  /** A group's variables (workflow group variables), to override `env` per server. */
  groupVariables?: (groupId: string) => Promise<Record<string, string>>
  /** After a successful run: e.g. read again the versions of the servers it touched. */
  afterSuccess?: (def: PipelineDefinition, connections: Connection[]) => void
}

type Active = {
  runner: PipelineRunner
  pipelineId: string
  store: PipelineStore
  /** The run as created; status changes arrive through `finishRun`. */
  lastRun?: PipelineRun
  approval?: {
    jobId: string
    message: string
    edit: PipelineApprovalEdit | null
    resolve: (answer: { ok: boolean; value?: string }) => void
  } | null
}

/** Persist step logs at most this often while a step streams. */
const SAVE_EVERY_MS = 2000

export class PipelineError extends Error {
  constructor(
    readonly code:
      | 'INVALID_YAML'
      | 'MISSING_INPUT'
      | 'NOT_FOUND'
      | 'ALREADY_RUNNING'
      | 'MISSING_SECRET'
      | 'UNKNOWN_TARGET',
    message: string
  ) {
    super(message)
  }
}

export function resolveTarget(connections: Connection[], ref: string): Connection | null {
  const byId = connections.find((c) => c.id === ref)
  if (byId) return byId
  const lower = ref.trim().toLowerCase()
  const byName = connections.filter((c) => c.name.trim().toLowerCase() === lower)
  return byName.length === 1 ? (byName[0] ?? null) : null
}

/** "Name (abc1234)" of the commit that triggered a poll run; null when it can't be read. */
async function commitAuthor(
  session: RemoteExecSession,
  poll: { path: string; branch: string },
  commit: string
): Promise<string | null> {
  try {
    const res = await session.exec(
      `cd ${shellQuote(poll.path)} && git fetch -q origin ${shellQuote(poll.branch)} && git log -1 --format=%an ${shellQuote(commit)}`,
      { timeoutMs: 60_000 }
    )
    const name = res.stdout.trim().split('\n').at(-1)?.trim()
    return res.exitCode === 0 && name ? `${name.slice(0, 80)} (${commit.slice(0, 7)})` : null
  } catch {
    return null
  }
}

export class PipelineService {
  private readonly active = new Map<string, Active>()
  private timer: ReturnType<typeof setInterval> | null = null
  private lastTick = ''
  private readonly polling = new Set<string>()
  private readonly lastPoll = new Map<string, number>()

  constructor(private readonly deps: PipelineServiceDeps) {}

  private get store(): PipelineStore {
    return this.deps.store()
  }

  list(): Promise<Pipeline[]> {
    return this.store.list()
  }

  get(id: string): Promise<Pipeline | null> {
    return this.store.get(id)
  }

  save(input: SavePipelineInput): Promise<Pipeline> {
    const parsed = parsePipelineYaml(input.yaml)
    if (!parsed.ok) {
      const first = parsed.issues[0]
      throw new PipelineError(
        'INVALID_YAML',
        first ? `${first.line ? `Linha ${first.line}: ` : ''}${first.message}` : 'YAML inválido'
      )
    }
    return this.saved(
      this.store.save({
        id: input.id,
        name: parsed.definition.name,
        yaml: input.yaml,
        triggersEnabled: input.triggersEnabled
      })
    )
  }

  private async saved<T>(p: Promise<T>): Promise<T> {
    const out = await p
    this.refreshTriggers()
    return out
  }

  delete(id: string): Promise<boolean> {
    return this.saved(this.store.delete(id))
  }

  async setSecret(input: SetPipelineSecretInput): Promise<Pipeline> {
    const store = this.store
    const pipeline = await store.get(input.pipelineId)
    if (!pipeline) throw new PipelineError('NOT_FOUND', 'Pipeline não encontrado')
    await store.setSecret(input.pipelineId, input.name, input.value)
    return (await store.get(input.pipelineId)) as Pipeline
  }

  /** Pipelines with triggers, from the last scheduler pass (sync for the quit dialog). */
  private triggerCount = 0

  activity(): PipelineActivity {
    return { running: this.active.size, activeTriggers: this.triggerCount }
  }

  private countTriggers(pipelines: Pipeline[]): number {
    return pipelines
      .filter((p) => p.triggersEnabled)
      .filter((p) => {
        const r = parsePipelineYaml(p.yaml)
        return r.ok && (r.definition.schedule.length > 0 || r.definition.poll != null)
      }).length
  }

  isRunning(pipelineId: string): boolean {
    return [...this.active.values()].some((a) => a.pipelineId === pipelineId)
  }

  async start(
    pipelineId: string,
    trigger: PipelineTrigger,
    givenInputs: Record<string, string> = {},
    author: string | null = null
  ): Promise<PipelineRun> {
    const store = this.store
    const pipeline = await store.get(pipelineId)
    if (!pipeline) throw new PipelineError('NOT_FOUND', 'Pipeline não encontrado')
    if (this.isRunning(pipelineId)) {
      throw new PipelineError('ALREADY_RUNNING', 'Este pipeline já está rodando')
    }
    const parsed = parsePipelineYaml(pipeline.yaml)
    if (!parsed.ok) throw new PipelineError('INVALID_YAML', 'O YAML salvo tem erros')
    const { values: inputs, missing: badInputs } = resolvePipelineInputs(
      parsed.definition.inputs,
      givenInputs
    )
    if (badInputs.length > 0) {
      throw new PipelineError('MISSING_INPUT', `Parâmetros inválidos: ${badInputs.join(', ')}`)
    }
    const def = withResolvedTargets(parsed.definition, inputs)

    const known = new Set(pipeline.secretNames)
    const missing = def.secrets.filter((n) => !known.has(n))
    if (missing.length > 0) {
      throw new PipelineError('MISSING_SECRET', `Secrets sem valor: ${missing.join(', ')}`)
    }
    const connections = await this.deps.targets.connections()
    const unknown = [...new Set(def.jobs.flatMap((j) => j.runsOn))].filter(
      (t) => !resolveTarget(connections, t)
    )
    if (unknown.length > 0) {
      throw new PipelineError(
        'UNKNOWN_TARGET',
        `Conexões não encontradas (ou nome repetido): ${unknown.join(', ')}`
      )
    }
    const secrets = await store.resolveSecrets(pipelineId, def.secrets)
    const unset = def.secrets.filter((n) => secrets[n] === undefined)
    if (unset.length > 0) {
      throw new PipelineError('MISSING_SECRET', `Secrets sem valor: ${unset.join(', ')}`)
    }
    // Each server's group may replace the YAML's env defaults (e.g. another API_DIR).
    const targetEnv = new Map<string, Record<string, string>>()
    if (this.deps.groupVariables) {
      for (const target of new Set(def.jobs.flatMap((j) => j.runsOn))) {
        const c = resolveTarget(connections, target)
        if (c) targetEnv.set(target, await this.deps.groupVariables(c.groupId).catch(() => ({})))
      }
    }
    return this.launch(
      store,
      pipeline,
      def,
      trigger,
      secrets,
      connections,
      inputs,
      author,
      (target) => targetEnv.get(target) ?? {}
    )
  }

  private async launch(
    store: PipelineStore,
    pipeline: Pipeline,
    def: PipelineDefinition,
    trigger: PipelineTrigger,
    secrets: Record<string, string>,
    connections: Connection[],
    inputs: Record<string, string>,
    author: string | null,
    targetEnv: (target: string) => Record<string, string> = () => ({})
  ): Promise<PipelineRun> {
    const leases: string[] = []
    const dirty = new Map<string, PipelineRunStep>()
    let runId = ''
    // One write in flight at a time; a failed write keeps the steps for the next one.
    let saving: Promise<void> = Promise.resolve()
    const flush = (): Promise<void> => {
      saving = saving.then(async () => {
        if (!runId || dirty.size === 0) return
        const steps = [...dirty.values()]
        dirty.clear()
        await store.saveSteps(runId, steps).catch(() => {
          for (const s of steps) if (!dirty.has(s.key)) dirty.set(s.key, s)
        })
      })
      return saving
    }
    const runner = new PipelineRunner(def, {
      secrets,
      inputs,
      targetEnv,
      authScript: async (session, target, hints, script) => {
        const connection = resolveTarget(connections, target)
        if (!connection || !this.deps.credentials) throw new Error('auth: conexão sem credenciais')
        return pipelineAuthScript(
          session,
          target,
          hints,
          script,
          await this.deps.credentials(connection.id)
        )
      },
      approve: (job, message, edit) =>
        new Promise<{ ok: boolean; value?: string }>((resolve) => {
          const active = this.active.get(runId)
          if (!active) return resolve({ ok: false })
          active.approval = { jobId: job.id, message, edit, resolve }
          const run = this.currentRun(runId)
          if (run) {
            this.deps.emit(runId, pipeline.id, { type: 'run', run })
            this.deps.notifyApproval?.(pipeline.name, job.name, message)
          }
        }),
      openTarget: async (target) => {
        const connection = resolveTarget(connections, target)
        if (!connection) throw new Error(`Conexão "${target}" não encontrada`)
        const leaseId = `pipeline:${randomUUID()}`
        leases.push(leaseId)
        return this.deps.targets.open(connection, leaseId)
      },
      onStep: (step) => {
        dirty.set(step.key, step)
        const { log: _log, ...rest } = step
        this.deps.emit(runId, pipeline.id, { type: 'step', step: rest })
        if (step.status !== 'running') void flush()
      },
      onLog: (key, chunk) => {
        const step = runner.snapshot().find((s) => s.key === key)
        if (step) dirty.set(key, step)
        this.deps.emit(runId, pipeline.id, { type: 'log', key, chunk })
      }
    })
    const run = await store.createRun(pipeline.id, trigger, def, runner.snapshot(), inputs, author)
    runId = run.id
    this.active.set(run.id, { runner, pipelineId: pipeline.id, store, lastRun: run })
    this.deps.emit(run.id, pipeline.id, { type: 'run', run })
    const saver = setInterval(() => void flush(), SAVE_EVERY_MS)

    void runner
      .run()
      .then(
        (status) => ({ status, error: null as string | null }),
        (err: unknown) => ({ status: 'failed' as const, error: (err as Error).message })
      )
      .then(async ({ status, error }) => {
        clearInterval(saver)
        for (const s of runner.snapshot()) dirty.set(s.key, s)
        await flush()
        for (const lease of leases) this.deps.targets.releaseVpn(lease)
        this.active.delete(run.id)
        const done = await store.finishRun(run.id, status, error).catch(() => null)
        if (status === 'success') this.deps.afterSuccess?.(def, connections)
        if (done) {
          this.deps.emit(run.id, pipeline.id, { type: 'run', run: done })
          if (trigger !== 'manual' || status !== 'success') this.deps.notify?.(pipeline.name, done)
        }
      })
    return run
  }

  async cancel(runId: string): Promise<boolean> {
    const a = this.active.get(runId)
    if (!a) return false
    a.approval?.resolve({ ok: false })
    await a.runner.cancel()
    return true
  }

  /** Answers a pending approval; false if nothing was waiting. */
  approve(runId: string, approved: boolean, value?: string): boolean {
    const a = this.active.get(runId)
    const pending = a?.approval
    if (!a || !pending) return false
    a.approval = null
    pending.resolve({ ok: approved, value })
    const run = this.currentRun(runId)
    if (run) this.deps.emit(runId, a.pipelineId, { type: 'run', run })
    return true
  }

  /** The run plus what only lives in memory: the pending approval and the live steps. */
  withLive<T extends PipelineRun>(run: T): T {
    const a = this.active.get(run.id)
    if (!a) return run
    const steps = 'steps' in run ? { steps: a.runner.snapshot() } : {}
    return {
      ...run,
      ...steps,
      pendingApproval: a.approval
        ? { jobId: a.approval.jobId, message: a.approval.message, edit: a.approval.edit }
        : null
    }
  }

  /** Whether this computer is executing the run (others only see the stored record). */
  isLocal(runId: string): boolean {
    return this.active.has(runId)
  }

  /** The run as known in memory, for events (no store round trip). */
  currentRun(runId: string): PipelineRun | null {
    const a = this.active.get(runId)
    const run = a?.lastRun
    if (!run || !a) return null
    return {
      ...run,
      pendingApproval: a?.approval
        ? { jobId: a.approval.jobId, message: a.approval.message, edit: a.approval.edit }
        : null
    }
  }

  async cancelAll(): Promise<void> {
    for (const a of this.active.values()) a.approval?.resolve({ ok: false })
    await Promise.all([...this.active.values()].map((a) => a.runner.cancel()))
  }

  // --- triggers (schedule + poll), only while the app is open ---

  /** Recounts pipelines with triggers (for the quit warning) after a change. */
  refreshTriggers(): void {
    void this.store
      .list()
      .then((p) => {
        this.triggerCount = this.countTriggers(p)
      })
      .catch(() => undefined)
  }

  startScheduler(): void {
    this.refreshTriggers()
    if (this.timer) return
    this.timer = setInterval(() => void this.tick(), 20_000)
  }

  stopScheduler(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  async tick(): Promise<void> {
    const now = this.deps.now?.() ?? new Date()
    const minute = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`
    const newMinute = minute !== this.lastTick
    this.lastTick = minute
    const store = this.store
    const pipelines = await store.list().catch(() => null)
    if (!pipelines) return
    this.triggerCount = this.countTriggers(pipelines)
    const slot = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}T${now.getUTCHours()}:${now.getUTCMinutes()}`
    for (const pipeline of pipelines) {
      if (!pipeline.triggersEnabled || this.isRunning(pipeline.id)) continue
      const parsed = parsePipelineYaml(pipeline.yaml)
      if (!parsed.ok) continue
      const def = parsed.definition
      if (
        newMinute &&
        def.schedule.some((c) => {
          const s = parseCron(c)
          return s ? cronMatches(s, now) : false
        })
      ) {
        // In an organization, only the first open North takes this minute.
        if (await store.claim(pipeline.id, slot).catch(() => false)) {
          await this.start(pipeline.id, 'schedule').catch(() => undefined)
        }
        continue
      }
      if (def.poll) {
        const last = this.lastPoll.get(pipeline.id) ?? 0
        if (now.getTime() - last >= def.poll.intervalMinutes * 60_000) {
          this.lastPoll.set(pipeline.id, now.getTime())
          void this.poll(store, pipeline.id, def)
        }
      }
    }
  }

  /** `git ls-remote` on the server; a new commit on the branch starts a run. */
  private async poll(
    store: PipelineStore,
    pipelineId: string,
    def: PipelineDefinition
  ): Promise<void> {
    const poll = def.poll
    if (!poll || this.polling.has(pipelineId)) return
    this.polling.add(pipelineId)
    const leaseId = `pipeline-poll:${randomUUID()}`
    let session: RemoteExecSession | null = null
    try {
      const connection = resolveTarget(await this.deps.targets.connections(), poll.runsOn)
      if (!connection) return
      session = await this.deps.targets.open(connection, leaseId)
      const res = await session.exec(
        `cd ${shellQuote(poll.path)} && git ls-remote origin ${shellQuote(`refs/heads/${poll.branch}`)}`,
        { timeoutMs: 60_000 }
      )
      const commit = res.stdout.trim().split(/\s+/)[0]
      if (res.exitCode !== 0 || !commit || !/^[0-9a-f]{7,64}$/.test(commit)) return
      // Shared in an organization: only the North that moves the head starts the run.
      const { previous, advanced } = await store.advancePoll(pipelineId, commit)
      // The first look only records where the branch is.
      if (advanced && previous && !this.isRunning(pipelineId)) {
        await this.start(pipelineId, 'poll', {}, await commitAuthor(session, poll, commit))
      }
    } catch {
      // Poll errors are silent; the next interval tries again.
    } finally {
      await session?.dispose().catch(() => undefined)
      this.deps.targets.releaseVpn(leaseId)
      this.polling.delete(pipelineId)
    }
  }
}
