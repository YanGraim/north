import type {
  ContainerActionInput,
  ContainerEngineStatus,
  ContainerErrorCode,
  ContainerGroup,
  ContainerHostOs,
  ContainerListing,
  ContainerLogMessage,
  ContainerMemoryLimitInput,
  ContainerResult,
  ContainerStats,
  ContainerSummary
} from '@shared/types'
import {
  ContainerActionInputSchema,
  ContainerIdSchema,
  ContainerMemoryLimitInputSchema
} from '@shared/types'
import {
  type CommandRunner,
  type CommandSpawner,
  classifyFailure,
  decodeOutput,
  parseInspect,
  parseStats,
  type RunResult,
  type StreamHandle
} from './docker-cli'
import type { DetectResult, EngineCommand } from './engine-detect'
import { LineSplitter } from './log-stream'

export const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000
const READ_TIMEOUT_MS = 10_000
const ACTION_TIMEOUT_MS = 30_000
export const LOG_TAIL_LINES = 500

export type ContainerServiceDeps = {
  detect: () => DetectResult
  run: CommandRunner
  spawn: CommandSpawner
  now: () => number
  os: ContainerHostOs
}

type Ran =
  | { ok: true; stdout: string; raw: RunResult }
  | { ok: false; code: ContainerErrorCode; raw?: RunResult }

const ACTION_ARGS = {
  start: 'start',
  stop: 'stop',
  restart: 'restart',
  remove: 'rm'
} as const

export class ContainerService {
  private readonly busy = new Set<string>()
  private readonly streams = new Set<StreamHandle>()

  constructor(private readonly deps: ContainerServiceDeps) {}

  private async exec(command: EngineCommand, args: string[], timeoutMs: number): Promise<Ran> {
    let raw: RunResult
    try {
      raw = await this.deps.run(command.file, [...command.prefix, ...args], {
        env: command.env,
        timeoutMs
      })
    } catch {
      return { ok: false, code: 'UNKNOWN' }
    }
    if (raw.exitCode === 0 && !raw.timedOut)
      return { ok: true, stdout: decodeOutput(raw.stdout), raw }
    const code = classifyFailure(
      {
        exitCode: raw.exitCode,
        stderr: decodeOutput(raw.stderr),
        timedOut: raw.timedOut,
        spawnError: raw.spawnError
      },
      command.kind
    )
    return { ok: false, code, raw }
  }

  async status(): Promise<ContainerEngineStatus> {
    const { os } = this.deps
    const detected = this.deps.detect()
    if (!detected.ok) return { ok: false, code: detected.code, os }
    const ran = await this.exec(
      detected.command,
      ['version', '--format', '{{json .Server.Version}}'],
      READ_TIMEOUT_MS
    )
    if (!ran.ok) return { ok: false, code: ran.code, os }
    let version: unknown
    try {
      version = JSON.parse(ran.stdout.trim())
    } catch {
      return { ok: false, code: 'MALFORMED_OUTPUT', os }
    }
    if (typeof version !== 'string') return { ok: false, code: 'MALFORMED_OUTPUT', os }
    return { ok: true, engine: { kind: detected.command.kind, version, os } }
  }

  private async summaries(command: EngineCommand): Promise<ContainerResult<ContainerSummary[]>> {
    const ps = await this.exec(command, ['ps', '--all', '--quiet', '--no-trunc'], READ_TIMEOUT_MS)
    if (!ps.ok) return { ok: false, code: ps.code }
    const ids = ps.stdout
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (ids.length === 0) return { ok: true, value: [] }
    if (!ids.every((id) => ContainerIdSchema.safeParse(id).success)) {
      return { ok: false, code: 'MALFORMED_OUTPUT' }
    }
    const inspect = await this.exec(command, ['inspect', ...ids], READ_TIMEOUT_MS)
    if (inspect.ok) return parseInspect(inspect.stdout)
    // A container removed between ps and inspect: inspect exits 1 but still prints the rest.
    if (inspect.code === 'CONTAINER_NOT_FOUND' && inspect.raw) {
      const partial = parseInspect(decodeOutput(inspect.raw.stdout))
      if (partial.ok) return partial
    }
    return { ok: false, code: inspect.code }
  }

  private isStale(c: ContainerSummary): boolean {
    if (c.state !== 'exited' && c.state !== 'dead') return false
    if (!c.finishedAt) return false
    return this.deps.now() - Date.parse(c.finishedAt) > STALE_AFTER_MS
  }

  async list(): Promise<ContainerResult<ContainerListing>> {
    const detected = this.deps.detect()
    if (!detected.ok) return { ok: false, code: detected.code }
    const result = await this.summaries(detected.command)
    if (!result.ok) return result
    const byProject = new Map<string | null, ContainerSummary[]>()
    for (const c of result.value) {
      byProject.set(c.project, [...(byProject.get(c.project) ?? []), c])
    }
    const groups: ContainerGroup[] = [...byProject.entries()]
      .map(([project, containers]) => ({
        project,
        containers: containers.sort((a, b) => a.name.localeCompare(b.name))
      }))
      .sort((a, b) =>
        a.project === null ? 1 : b.project === null ? -1 : a.project.localeCompare(b.project)
      )
    return { ok: true, value: { groups, stale: result.value.filter((c) => this.isStale(c)) } }
  }

  async stats(): Promise<ContainerResult<ContainerStats[]>> {
    const detected = this.deps.detect()
    if (!detected.ok) return { ok: false, code: detected.code }
    const ran = await this.exec(
      detected.command,
      ['stats', '--no-stream', '--no-trunc', '--format', '{{json .}}'],
      READ_TIMEOUT_MS
    )
    if (!ran.ok) return { ok: false, code: ran.code }
    return parseStats(ran.stdout)
  }

  private async locked(id: string, args: string[]): Promise<ContainerResult<null>> {
    const detected = this.deps.detect()
    if (!detected.ok) return { ok: false, code: detected.code }
    if (this.busy.has(id)) return { ok: false, code: 'BUSY' }
    this.busy.add(id)
    try {
      const ran = await this.exec(detected.command, args, ACTION_TIMEOUT_MS)
      return ran.ok ? { ok: true, value: null } : { ok: false, code: ran.code }
    } finally {
      this.busy.delete(id)
    }
  }

  async act(input: ContainerActionInput): Promise<ContainerResult<null>> {
    const parsed = ContainerActionInputSchema.safeParse(input)
    if (!parsed.success) return { ok: false, code: 'INVALID_INPUT' }
    const { id, action } = parsed.data
    return this.locked(id, [ACTION_ARGS[action], id])
  }

  async setMemoryLimit(input: ContainerMemoryLimitInput): Promise<ContainerResult<null>> {
    const parsed = ContainerMemoryLimitInputSchema.safeParse(input)
    if (!parsed.success) return { ok: false, code: 'INVALID_INPUT' }
    const bytes = String(parsed.data.bytes)
    return this.locked(parsed.data.id, [
      'update',
      '--memory',
      bytes,
      '--memory-swap',
      bytes,
      parsed.data.id
    ])
  }

  async removeStale(): Promise<ContainerResult<{ removed: number; failed: number }>> {
    const listing = await this.list()
    if (!listing.ok) return listing
    let removed = 0
    let failed = 0
    for (const c of listing.value.stale) {
      const result = await this.act({ id: c.id, action: 'remove' })
      if (result.ok) removed++
      else failed++
    }
    return { ok: true, value: { removed, failed } }
  }

  openLogs(
    id: string,
    sink: (message: ContainerLogMessage) => void
  ): ContainerResult<{ close: () => void }> {
    if (!ContainerIdSchema.safeParse(id).success) return { ok: false, code: 'INVALID_INPUT' }
    const detected = this.deps.detect()
    if (!detected.ok) return { ok: false, code: detected.code }
    const { command } = detected
    let stream: StreamHandle
    try {
      stream = this.deps.spawn(
        command.file,
        [...command.prefix, 'logs', '--follow', '--tail', String(LOG_TAIL_LINES), id],
        { env: command.env }
      )
    } catch (error) {
      const spawnError = (error as { code?: unknown }).code
      return {
        ok: false,
        code: classifyFailure(
          {
            exitCode: null,
            stderr: '',
            timedOut: false,
            spawnError: typeof spawnError === 'string' ? spawnError : 'UNKNOWN'
          },
          command.kind
        )
      }
    }
    this.streams.add(stream)
    let closed = false
    const splitter = new LineSplitter()
    stream.onData((chunk) => {
      if (closed) return
      const lines = splitter.push(chunk)
      if (lines.length) sink({ type: 'lines', lines })
    })
    stream.onExit(({ exitCode, stderr }) => {
      if (closed) return
      closed = true
      this.streams.delete(stream)
      const tail = splitter.flush()
      if (tail.length) sink({ type: 'lines', lines: tail })
      const code =
        exitCode === 0 || exitCode === null
          ? null
          : classifyFailure(
              { exitCode, stderr: decodeOutput(stderr), timedOut: false },
              command.kind
            )
      sink({ type: 'end', code })
    })
    const close = (): void => {
      if (closed) return
      closed = true
      this.streams.delete(stream)
      stream.kill()
    }
    return { ok: true, value: { close } }
  }

  closeAllLogs(): void {
    for (const stream of this.streams) stream.kill()
    this.streams.clear()
  }
}
