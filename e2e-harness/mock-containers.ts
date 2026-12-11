import type {
  ContainerAction,
  ContainerEngineStatus,
  ContainerErrorCode,
  ContainerListing,
  ContainerLogMessage,
  ContainerResult,
  ContainerStats,
  ContainerSummary,
  NorthApiContainers
} from './mock-containers-types'

const DAY = 24 * 60 * 60 * 1000

function make(name: string, overrides: Partial<ContainerSummary> = {}): ContainerSummary {
  return {
    id: `${name}-id`,
    name,
    image: 'nginx:1.27',
    state: 'running',
    project: null,
    service: null,
    finishedAt: null,
    createdAt: new Date(Date.now() - 2 * DAY).toISOString(),
    memoryLimit: 0,
    ports: [],
    ...overrides
  }
}

function defaultContainers(): ContainerSummary[] {
  return [
    make('shop-web-1', { project: 'shop', service: 'web', ports: ['8080→80/tcp'] }),
    make('shop-db-1', {
      project: 'shop',
      service: 'db',
      image: 'postgres:16',
      memoryLimit: 512 * 1024 * 1024
    }),
    make('scratch', {
      image: 'alpine:3',
      state: 'exited',
      finishedAt: new Date(Date.now() - DAY).toISOString()
    }),
    make('old-redis', {
      image: 'redis:7',
      state: 'exited',
      finishedAt: new Date(Date.now() - 20 * DAY).toISOString()
    })
  ]
}

/** Scriptable `window.north.containers` for Cypress — `window.__containersMock` drives it. */
export function createContainersMock(): NorthApiContainers {
  let engine: ContainerEngineStatus = {
    ok: true,
    engine: { kind: 'colima', version: '27.3.1', os: 'darwin' }
  }
  let containers = defaultContainers()
  let failNext: ContainerErrorCode | null = null
  const calls: { action: ContainerAction; id: string }[] = []
  const logListeners = new Set<(m: ContainerLogMessage) => void>()

  const listing = (): ContainerListing => {
    const groups = new Map<string | null, ContainerSummary[]>()
    for (const c of containers) groups.set(c.project, [...(groups.get(c.project) ?? []), c])
    return {
      groups: [...groups.entries()]
        .map(([project, items]) => ({ project, containers: items }))
        .sort((a, b) => (a.project === null ? 1 : b.project === null ? -1 : 0)),
      stale: containers.filter(
        (c) =>
          c.state === 'exited' && c.finishedAt && Date.now() - Date.parse(c.finishedAt) > 7 * DAY
      )
    }
  }
  const guard = <T>(value: T): ContainerResult<T> => {
    if (failNext) {
      const code = failNext
      failNext = null
      return { ok: false, code }
    }
    return { ok: true, value }
  }

  const control = {
    setEngine: (status: ContainerEngineStatus) => {
      engine = status
    },
    failNext: (code: ContainerErrorCode) => {
      failNext = code
    },
    calls,
    emitLog: (lines: string[]) => {
      for (const l of logListeners) l({ type: 'lines', lines })
    },
    endLog: (code: ContainerErrorCode | null) => {
      for (const l of logListeners) l({ type: 'end', code })
    },
    openLogs: () => logListeners.size
  }
  ;(window as unknown as { __containersMock: typeof control }).__containersMock = control

  return {
    status: async () => engine,
    list: async () => guard(listing()),
    stats: async (): Promise<ContainerResult<ContainerStats[]>> => ({
      ok: true,
      value: containers
        .filter((c) => c.state === 'running')
        .map((c) => ({
          id: c.id,
          cpuPercent: 1.5,
          memoryUsage: 64 * 1024 * 1024,
          memoryLimit: c.memoryLimit || 2 * 1024 ** 3
        }))
    }),
    act: async ({ id, action }) => {
      calls.push({ id, action })
      const result = guard(null)
      if (!result.ok) return result
      if (action === 'remove') containers = containers.filter((c) => c.id !== id)
      else {
        containers = containers.map((c) =>
          c.id === id ? { ...c, state: action === 'stop' ? 'exited' : 'running' } : c
        )
      }
      return result
    },
    setMemoryLimit: async ({ id, bytes }) => {
      const result = guard(null)
      if (result.ok)
        containers = containers.map((c) => (c.id === id ? { ...c, memoryLimit: bytes } : c))
      return result
    },
    removeStale: async () => {
      const stale = new Set(listing().stale.map((c) => c.id))
      containers = containers.filter((c) => !stale.has(c.id))
      return { ok: true, value: { removed: stale.size, failed: 0 } }
    },
    openLogs: async (_id, onMessage) => {
      logListeners.add(onMessage)
      setTimeout(() => onMessage({ type: 'lines', lines: ['booting', 'ready on :80'] }), 0)
      return { ok: true, close: () => logListeners.delete(onMessage) }
    }
  }
}
