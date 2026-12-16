import { expandPipelineExpressions, jobLayers, maskSecrets } from '@shared/lib/pipeline-yaml'
import { shellQuote } from '@shared/lib/shell-quote'
import type {
  PipelineCondition,
  PipelineDefinition,
  PipelineJobDef,
  PipelineRunStatus,
  PipelineRunStep
} from '@shared/types'
import type { RemoteExecSession } from '../workflows/remote-exec-service'

/** Kept per step; the tail beyond this is dropped with a note. */
export const STEP_LOG_LIMIT = 1024 * 1024

export type RunnerDeps = {
  /** Opens an SSH exec session on a `runs-on` entry (name or id). */
  openTarget: (target: string) => Promise<RemoteExecSession>
  secrets: Record<string, string>
  onStep: (step: PipelineRunStep) => void
  onLog: (key: string, chunk: string) => void
  maxParallel?: number
}

type StepState = PipelineRunStep

export function stepKey(jobId: string, target: string, index: number): string {
  return `${jobId}:${target}:${index}`
}

/** Every step of every job instance, all queued. */
export function initialSteps(def: PipelineDefinition): PipelineRunStep[] {
  return def.jobs.flatMap((job) =>
    job.runsOn.flatMap((target) =>
      job.steps.map((step, index) => ({
        key: stepKey(job.id, target, index),
        jobId: job.id,
        target,
        index,
        name: step.name,
        status: 'queued' as const,
        exitCode: null,
        startedAt: null,
        finishedAt: null,
        log: ''
      }))
    )
  )
}

function conditionHolds(cond: PipelineCondition, failedSoFar: boolean): boolean {
  if (cond === 'always') return true
  if (cond === 'failure') return failedSoFar
  return !failedSoFar
}

/** Masks only whole lines, so a secret split across two chunks never leaks. */
class MaskedLineBuffer {
  private pending = ''
  constructor(
    private readonly secrets: string[],
    private readonly emit: (text: string) => void
  ) {}
  push(chunk: string): void {
    this.pending += chunk
    const cut = this.pending.lastIndexOf('\n')
    if (cut < 0) {
      if (this.pending.length > 64 * 1024) this.flush()
      return
    }
    const ready = this.pending.slice(0, cut + 1)
    this.pending = this.pending.slice(cut + 1)
    this.emit(maskSecrets(ready, this.secrets))
  }
  flush(): void {
    if (!this.pending) return
    const rest = this.pending
    this.pending = ''
    this.emit(maskSecrets(rest, this.secrets))
  }
}

/**
 * Runs a parsed pipeline: layers of jobs in order, jobs of a layer (and each
 * `runs-on` target) in parallel, steps of a job instance in sequence on one
 * SSH connection.
 */
export class PipelineRunner {
  private readonly steps = new Map<string, StepState>()
  private readonly sessions = new Set<RemoteExecSession>()
  private cancelled = false
  private readonly secretValues: string[]

  constructor(
    private readonly def: PipelineDefinition,
    private readonly deps: RunnerDeps
  ) {
    for (const s of initialSteps(def)) this.steps.set(s.key, s)
    this.secretValues = Object.values(deps.secrets)
  }

  snapshot(): PipelineRunStep[] {
    return [...this.steps.values()].map((s) => ({ ...s }))
  }

  async cancel(): Promise<void> {
    this.cancelled = true
    await Promise.all([...this.sessions].map((s) => s.dispose().catch(() => undefined)))
  }

  async run(): Promise<PipelineRunStatus> {
    const layers = jobLayers(this.def.jobs) ?? []
    const jobStatus = new Map<string, 'success' | 'failed' | 'skipped' | 'cancelled'>()
    const byId = new Map(this.def.jobs.map((j) => [j.id, j]))
    const limit = createLimiter(this.deps.maxParallel ?? 4)

    for (const layer of layers) {
      await Promise.all(
        layer.map(async (id) => {
          const job = byId.get(id)
          if (!job) return
          const needs = job.needs.map((n) => jobStatus.get(n))
          const needFailed = needs.some((s) => s === 'failed' || s === 'cancelled')
          const needSkipped = needs.some((s) => s === 'skipped')
          const runs =
            job.if === 'always' || (job.if === 'failure' ? needFailed : !needFailed && !needSkipped)
          if (this.cancelled || !runs) {
            this.finishJob(job, this.cancelled ? 'cancelled' : 'skipped')
            jobStatus.set(id, this.cancelled ? 'cancelled' : 'skipped')
            return
          }
          const results = await Promise.all(
            job.runsOn.map((target) => limit(() => this.runInstance(job, target)))
          )
          const status = results.includes('cancelled')
            ? 'cancelled'
            : results.includes('failed')
              ? 'failed'
              : 'success'
          jobStatus.set(id, status)
        })
      )
    }
    const all = [...jobStatus.values()]
    if (this.cancelled || all.includes('cancelled')) return 'cancelled'
    return all.includes('failed') ? 'failed' : 'success'
  }

  private update(key: string, patch: Partial<StepState>): void {
    const cur = this.steps.get(key)
    if (!cur) return
    const next = { ...cur, ...patch }
    this.steps.set(key, next)
    this.deps.onStep(next)
  }

  private appendLog(key: string, text: string): void {
    const cur = this.steps.get(key)
    if (!cur || !text) return
    if (cur.log.length >= STEP_LOG_LIMIT) return
    let add = text
    if (cur.log.length + add.length > STEP_LOG_LIMIT) {
      add = `${add.slice(0, STEP_LOG_LIMIT - cur.log.length)}\n[log truncated]\n`
    }
    cur.log += add
    this.deps.onLog(key, add)
  }

  private finishJob(job: PipelineJobDef, status: 'skipped' | 'cancelled'): void {
    for (const target of job.runsOn) {
      job.steps.forEach((_, i) => {
        this.update(stepKey(job.id, target, i), { status })
      })
    }
  }

  private async runInstance(
    job: PipelineJobDef,
    target: string
  ): Promise<'success' | 'failed' | 'cancelled'> {
    let session: RemoteExecSession | null = null
    let failed = false
    const jobDeadline = job.timeoutMinutes ? Date.now() + job.timeoutMinutes * 60_000 : null
    const ensureSession = async (): Promise<RemoteExecSession> => {
      if (session) return session
      const s = await this.deps.openTarget(target)
      this.sessions.add(s)
      session = s
      return s
    }
    const drop = async (): Promise<void> => {
      const s = session
      session = null
      if (s) {
        this.sessions.delete(s)
        await s.dispose().catch(() => undefined)
      }
    }

    try {
      for (const [index, step] of job.steps.entries()) {
        const key = stepKey(job.id, target, index)
        if (this.cancelled) {
          this.update(key, { status: 'cancelled' })
          continue
        }
        if (!conditionHolds(step.if, failed)) {
          this.update(key, { status: 'skipped' })
          continue
        }
        const startedAt = new Date().toISOString()
        this.update(key, { status: 'running', startedAt })
        const buffer = new MaskedLineBuffer(this.secretValues, (t) => this.appendLog(key, t))
        const env = { ...this.def.env, ...job.env, ...step.env }
        const ctx = { secrets: this.deps.secrets, env }
        const exports = Object.entries(env)
          .map(([k, v]) => `export ${k}=${shellQuote(expandPipelineExpressions(v, ctx))}`)
          .join('\n')
        const script = `set -e\n${exports}\n${expandPipelineExpressions(step.run, ctx)}`
        let timeoutMs = step.timeoutMinutes ? step.timeoutMinutes * 60_000 : undefined
        if (jobDeadline) {
          const left = Math.max(1000, jobDeadline - Date.now())
          timeoutMs = timeoutMs ? Math.min(timeoutMs, left) : left
        }
        let exitCode: number | null = null
        let status: PipelineRunStatus
        try {
          const s = await ensureSession()
          const res = await s.exec(script, {
            timeoutMs,
            onStdout: (c) => buffer.push(c),
            onStderr: (c) => buffer.push(c)
          })
          exitCode = res.exitCode
          status = res.exitCode === 0 ? 'success' : 'failed'
        } catch (err) {
          buffer.flush()
          if (this.cancelled) status = 'cancelled'
          else {
            status = 'failed'
            this.appendLog(key, `\n${maskSecrets((err as Error).message, this.secretValues)}\n`)
            // A timed-out or broken channel may leave the connection unusable.
            await drop()
          }
        }
        buffer.flush()
        if (status === 'failed' && step.continueOnError) {
          this.appendLog(key, '\n[continue-on-error]\n')
        } else if (status === 'failed') failed = true
        this.update(key, { status, exitCode, finishedAt: new Date().toISOString() })
      }
    } finally {
      await drop()
    }
    if (this.cancelled) return 'cancelled'
    return failed ? 'failed' : 'success'
  }
}

function createLimiter(max: number) {
  let active = 0
  const queue: Array<() => void> = []
  return async <T>(fn: () => Promise<T>): Promise<T> => {
    if (active >= max) await new Promise<void>((r) => queue.push(r))
    active++
    try {
      return await fn()
    } finally {
      active--
      queue.shift()?.()
    }
  }
}
