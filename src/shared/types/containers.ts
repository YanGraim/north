import { z } from 'zod'

/** Typed failure codes; the renderer translates them (never user-facing text in main). */
export const ContainerErrorCodeSchema = z.enum([
  'ENGINE_NOT_FOUND',
  'COLIMA_STOPPED',
  'DAEMON_NOT_RUNNING',
  'PERMISSION_DENIED',
  'WSL_NOT_INSTALLED',
  'WSL_NOT_RUNNING',
  'TIMEOUT',
  'MALFORMED_OUTPUT',
  'CONTAINER_NOT_FOUND',
  'CONTAINER_RUNNING',
  'BUSY',
  'INVALID_INPUT',
  'UNKNOWN'
])
export type ContainerErrorCode = z.infer<typeof ContainerErrorCodeSchema>

export const ContainerEngineKindSchema = z.enum([
  'colima',
  'orbstack',
  'docker-desktop',
  'docker',
  'wsl',
  'custom'
])
export type ContainerEngineKind = z.infer<typeof ContainerEngineKindSchema>

export type ContainerHostOs = 'darwin' | 'linux' | 'win32'

export type ContainerEngineInfo = {
  kind: ContainerEngineKind
  /** Server version reported by the daemon. */
  version: string
  os: ContainerHostOs
}

export type ContainerEngineStatus =
  | { ok: true; engine: ContainerEngineInfo }
  | { ok: false; code: ContainerErrorCode; os: ContainerHostOs }

export const ContainerStateSchema = z.enum([
  'running',
  'exited',
  'paused',
  'restarting',
  'created',
  'dead',
  'removing'
])
export type ContainerState = z.infer<typeof ContainerStateSchema>

export type ContainerSummary = {
  id: string
  name: string
  image: string
  state: ContainerState
  /** Compose project label, or null for stand-alone containers. */
  project: string | null
  /** Compose service label, when present. */
  service: string | null
  /** ISO time the container last stopped; null if never/running. */
  finishedAt: string | null
  /** ISO creation time. */
  createdAt: string
  /** Memory limit in bytes (0 = unlimited). */
  memoryLimit: number
  /** Published ports, e.g. "8080→80/tcp". */
  ports: string[]
}

export type ContainerGroup = {
  /** Compose project name; null for the stand-alone group. */
  project: string | null
  containers: ContainerSummary[]
}

export type ContainerListing = {
  groups: ContainerGroup[]
  /** Containers stopped for more than the cleanup threshold (7 days). */
  stale: ContainerSummary[]
}

export type ContainerResult<T> = { ok: true; value: T } | { ok: false; code: ContainerErrorCode }

export type ContainerStats = {
  id: string
  cpuPercent: number
  memoryUsage: number
  memoryLimit: number
}

export const ContainerActionSchema = z.enum(['start', 'stop', 'restart', 'remove'])
export type ContainerAction = z.infer<typeof ContainerActionSchema>

/** Docker ids/names only; never something argv could read as a flag. */
export const ContainerIdSchema = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/)

export const MIN_MEMORY_LIMIT = 6 * 1024 * 1024
export const MAX_MEMORY_LIMIT = 1024 * 1024 * 1024 * 1024

export const ContainerActionInputSchema = z.object({
  id: ContainerIdSchema,
  action: ContainerActionSchema
})
export type ContainerActionInput = z.infer<typeof ContainerActionInputSchema>

export const ContainerMemoryLimitInputSchema = z.object({
  id: ContainerIdSchema,
  bytes: z.number().int().min(MIN_MEMORY_LIMIT).max(MAX_MEMORY_LIMIT)
})
export type ContainerMemoryLimitInput = z.infer<typeof ContainerMemoryLimitInputSchema>

/** Messages on a container log MessagePort. */
export type ContainerLogMessage =
  | { type: 'lines'; lines: string[] }
  | { type: 'end'; code: ContainerErrorCode | null }

export type ContainerLogsOpenResult =
  | { ok: true; streamId: string }
  | { ok: false; code: ContainerErrorCode }
