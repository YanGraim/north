import type {
  ContainerEngineKind,
  ContainerErrorCode,
  ContainerResult,
  ContainerState,
  ContainerStats,
  ContainerSummary
} from '@shared/types'
import { ContainerStateSchema } from '@shared/types'

export type RunResult = {
  exitCode: number | null
  stdout: Uint8Array
  stderr: Uint8Array
  timedOut: boolean
  /** errno code when the executable could not be started (ENOENT, EACCES…). */
  spawnError?: string
}

export type RunOptions = { env: Record<string, string>; timeoutMs: number }
export type CommandRunner = (
  file: string,
  args: string[],
  options: RunOptions
) => Promise<RunResult>

export type StreamExit = { exitCode: number | null; stderr: Uint8Array }
export interface StreamHandle {
  onData(listener: (chunk: Uint8Array) => void): void
  onExit(listener: (exit: StreamExit) => void): void
  kill(): void
}
export type CommandSpawner = (
  file: string,
  args: string[],
  options: { env: Record<string, string> }
) => StreamHandle

export type FailureInput = {
  exitCode: number | null
  stderr: string
  timedOut: boolean
  spawnError?: string
}

/** Maps CLI failures to typed codes. stderr text is matched, never shown to the user. */
export function classifyFailure(
  input: FailureInput,
  kind: ContainerEngineKind
): ContainerErrorCode {
  if (input.timedOut) return 'TIMEOUT'
  if (input.spawnError === 'ENOENT')
    return kind === 'wsl' ? 'WSL_NOT_INSTALLED' : 'ENGINE_NOT_FOUND'
  if (input.spawnError === 'EACCES') return 'PERMISSION_DENIED'
  const err = input.stderr
  if (/no such (container|object)/i.test(err)) return 'CONTAINER_NOT_FOUND'
  if (/container is running|cannot remove a running container/i.test(err))
    return 'CONTAINER_RUNNING'
  if (/permission denied/i.test(err)) return 'PERMISSION_DENIED'
  if (/no installed distributions|DEFAULT_DISTRO_NOT_FOUND/i.test(err)) return 'WSL_NOT_RUNNING'
  if (/subsystem for linux.*(not (been )?enabled|not installed)/i.test(err))
    return 'WSL_NOT_INSTALLED'
  if (input.exitCode === 127 || /docker: (command )?not found|command not found/i.test(err)) {
    return 'ENGINE_NOT_FOUND'
  }
  if (
    /cannot connect to the docker daemon|is the docker daemon running|error during connect|connection refused|docker_engine/i.test(
      err
    )
  ) {
    return kind === 'colima' ? 'COLIMA_STOPPED' : 'DAEMON_NOT_RUNNING'
  }
  return 'UNKNOWN'
}

/** UTF-8 with replacement; wsl.exe prints its own errors as UTF-16LE. */
export function decodeOutput(bytes: Uint8Array): string {
  if (bytes.length >= 4) {
    let zeros = 0
    for (let i = 1; i < bytes.length; i += 2) if (bytes[i] === 0) zeros++
    if (zeros / Math.floor(bytes.length / 2) > 0.4) {
      return new TextDecoder('utf-16le').decode(bytes).replace(/^﻿/, '')
    }
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
}

type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null)

function parsePorts(value: unknown): string[] {
  if (!isObject(value)) return []
  const out = new Set<string>()
  for (const [containerPort, bindings] of Object.entries(value)) {
    if (!Array.isArray(bindings)) continue
    for (const binding of bindings) {
      const hostPort = isObject(binding) ? str(binding.HostPort) : null
      if (hostPort) out.add(`${hostPort}→${containerPort}`)
    }
  }
  return [...out]
}

function toState(value: unknown): ContainerState {
  const parsed = ContainerStateSchema.safeParse(value)
  return parsed.success ? parsed.data : 'dead'
}

function validTime(value: unknown): string | null {
  const s = str(value)
  if (!s || s.startsWith('0001-')) return null
  return Number.isNaN(Date.parse(s)) ? null : s
}

export function parseInspect(stdout: string): ContainerResult<ContainerSummary[]> {
  let data: unknown
  try {
    data = JSON.parse(stdout)
  } catch {
    return { ok: false, code: 'MALFORMED_OUTPUT' }
  }
  if (!Array.isArray(data)) return { ok: false, code: 'MALFORMED_OUTPUT' }
  const out: ContainerSummary[] = []
  for (const item of data) {
    if (!isObject(item)) return { ok: false, code: 'MALFORMED_OUTPUT' }
    const id = str(item.Id)
    const config = isObject(item.Config) ? item.Config : null
    const stateObj = isObject(item.State) ? item.State : null
    if (!id || !config || !stateObj) return { ok: false, code: 'MALFORMED_OUTPUT' }
    const labels = isObject(config.Labels) ? config.Labels : {}
    const state = toState(stateObj.Status)
    const host = isObject(item.HostConfig) ? item.HostConfig : {}
    const network = isObject(item.NetworkSettings) ? item.NetworkSettings : {}
    out.push({
      id,
      name: (str(item.Name) ?? id.slice(0, 12)).replace(/^\//, ''),
      image: str(config.Image) ?? '',
      state,
      project: str(labels['com.docker.compose.project']),
      service: str(labels['com.docker.compose.service']),
      finishedAt: state === 'running' ? null : validTime(stateObj.FinishedAt),
      createdAt: str(item.Created) ?? '',
      memoryLimit: typeof host.Memory === 'number' ? host.Memory : 0,
      ports: parsePorts(network.Ports)
    })
  }
  return { ok: true, value: out }
}

const UNITS: Record<string, number> = {
  b: 1,
  kb: 1e3,
  mb: 1e6,
  gb: 1e9,
  tb: 1e12,
  kib: 1024,
  mib: 1024 ** 2,
  gib: 1024 ** 3,
  tib: 1024 ** 4
}

export function parseSize(text: string): number {
  const match = /^\s*([\d.]+)\s*([a-zA-Z]+)\s*$/.exec(text)
  if (!match) return 0
  const factor = UNITS[match[2]?.toLowerCase() ?? '']
  const value = Number(match[1])
  if (!factor || Number.isNaN(value)) return 0
  return Math.round(value * factor)
}

export function parseStats(stdout: string): ContainerResult<ContainerStats[]> {
  const out: ContainerStats[] = []
  for (const line of stdout.split(/\r?\n/)) {
    if (!line.trim()) continue
    let row: unknown
    try {
      row = JSON.parse(line)
    } catch {
      return { ok: false, code: 'MALFORMED_OUTPUT' }
    }
    if (!isObject(row) || !str(row.ID)) return { ok: false, code: 'MALFORMED_OUTPUT' }
    const cpu = Number.parseFloat(str(row.CPUPerc) ?? '')
    const [usage = '', limit = ''] = (str(row.MemUsage) ?? '').split('/')
    out.push({
      id: str(row.ID) as string,
      cpuPercent: Number.isFinite(cpu) ? cpu : 0,
      memoryUsage: parseSize(usage),
      memoryLimit: parseSize(limit)
    })
  }
  return { ok: true, value: out }
}
