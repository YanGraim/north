import type { ContainerLogMessage } from '@shared/types'
import { describe, expect, it, vi } from 'vitest'
import { ContainerService, type ContainerServiceDeps } from './container-service'
import type { CommandRunner, CommandSpawner, RunResult, StreamHandle } from './docker-cli'
import type { DetectResult } from './engine-detect'

const enc = (s: string): Uint8Array => new TextEncoder().encode(s)
const okRun = (stdout: string): RunResult => ({
  exitCode: 0,
  stdout: enc(stdout),
  stderr: new Uint8Array(),
  timedOut: false
})
const failRun = (stderr: string, exitCode = 1): RunResult => ({
  exitCode,
  stdout: new Uint8Array(),
  stderr: enc(stderr),
  timedOut: false
})

const engine: DetectResult = {
  ok: true,
  command: {
    kind: 'docker',
    file: '/usr/bin/docker',
    prefix: [],
    env: { DOCKER_HOST: 'unix:///var/run/docker.sock' }
  }
}

const NOW = Date.parse('2026-12-11T12:00:00Z')

function container(id: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    Id: id,
    Name: `/${id}`,
    Created: '2026-12-01T00:00:00Z',
    Config: { Image: 'img', Labels: {} },
    State: { Status: 'running', FinishedAt: '0001-01-01T00:00:00Z' },
    HostConfig: { Memory: 0 },
    NetworkSettings: { Ports: {} },
    ...overrides
  }
}

function service(run: CommandRunner, extra: Partial<ContainerServiceDeps> = {}): ContainerService {
  return new ContainerService({
    detect: () => engine,
    run,
    spawn: () => {
      throw new Error('no spawn')
    },
    now: () => NOW,
    os: 'linux',
    ...extra
  })
}

describe('ContainerService.status', () => {
  it('returns the detect failure code without running anything', async () => {
    const run = vi.fn<CommandRunner>()
    const svc = service(run, { detect: () => ({ ok: false, code: 'ENGINE_NOT_FOUND' }) })
    expect(await svc.status()).toEqual({ ok: false, code: 'ENGINE_NOT_FOUND', os: 'linux' })
    expect(run).not.toHaveBeenCalled()
  })

  it('reports the server version', async () => {
    const svc = service(async () => okRun('"27.3.1"\n'))
    expect(await svc.status()).toEqual({
      ok: true,
      engine: { kind: 'docker', version: '27.3.1', os: 'linux' }
    })
  })

  it('classifies a stopped daemon and permission problems', async () => {
    const stopped = service(async () =>
      failRun(
        'Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?'
      )
    )
    expect(await stopped.status()).toEqual({ ok: false, code: 'DAEMON_NOT_RUNNING', os: 'linux' })
    const denied = service(async () => failRun('permission denied while trying to connect'))
    expect(await denied.status()).toEqual({ ok: false, code: 'PERMISSION_DENIED', os: 'linux' })
  })

  it('maps a timeout', async () => {
    const svc = service(async () => ({ ...failRun(''), exitCode: null, timedOut: true }))
    expect(await svc.status()).toEqual({ ok: false, code: 'TIMEOUT', os: 'linux' })
  })

  it('passes the engine env and argv without a shell', async () => {
    const run = vi.fn<CommandRunner>(async () => okRun('"1"'))
    await service(run).status()
    expect(run).toHaveBeenCalledWith(
      '/usr/bin/docker',
      ['version', '--format', '{{json .Server.Version}}'],
      expect.objectContaining({ env: { DOCKER_HOST: 'unix:///var/run/docker.sock' } })
    )
  })

  it('treats a malformed version as MALFORMED_OUTPUT', async () => {
    const svc = service(async () => okRun('<html>'))
    expect(await svc.status()).toEqual({ ok: false, code: 'MALFORMED_OUTPUT', os: 'linux' })
  })
})

describe('ContainerService.list', () => {
  it('returns an empty listing without calling inspect', async () => {
    const run = vi.fn<CommandRunner>(async () => okRun('\n'))
    expect(await service(run).list()).toEqual({ ok: true, value: { groups: [], stale: [] } })
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('groups by compose project and puts stand-alone last', async () => {
    const data = [
      container('c1', { Config: { Image: 'i', Labels: { 'com.docker.compose.project': 'shop' } } }),
      container('c2'),
      container('c3', { Config: { Image: 'i', Labels: { 'com.docker.compose.project': 'api' } } })
    ]
    const run: CommandRunner = async (_f, args) =>
      args[0] === 'ps' ? okRun('c1\nc2\nc3\n') : okRun(JSON.stringify(data))
    const result = await service(run).list()
    expect(result.ok && result.value.groups.map((g) => g.project)).toEqual(['api', 'shop', null])
  })

  it('lists containers stopped more than 7 days ago as stale', async () => {
    const data = [
      container('old', { State: { Status: 'exited', FinishedAt: '2026-12-01T00:00:00Z' } }),
      container('recent', { State: { Status: 'exited', FinishedAt: '2026-12-10T00:00:00Z' } }),
      container('never', { State: { Status: 'created', FinishedAt: '0001-01-01T00:00:00Z' } })
    ]
    const run: CommandRunner = async (_f, args) =>
      args[0] === 'ps' ? okRun('old\nrecent\nnever') : okRun(JSON.stringify(data))
    const result = await service(run).list()
    expect(result.ok && result.value.stale.map((c) => c.id)).toEqual(['old'])
  })

  it('keeps the survivors when a container vanished between ps and inspect', async () => {
    const run: CommandRunner = async (_f, args) =>
      args[0] === 'ps'
        ? okRun('c1\ngone\n')
        : {
            ...failRun('Error: No such object: gone'),
            stdout: enc(JSON.stringify([container('c1')]))
          }
    const result = await service(run).list()
    expect(result.ok && result.value.groups[0]?.containers.map((c) => c.id)).toEqual(['c1'])
  })

  it('returns MALFORMED_OUTPUT for garbage inspect output', async () => {
    const run: CommandRunner = async (_f, args) => (args[0] === 'ps' ? okRun('c1') : okRun('nope'))
    expect(await service(run).list()).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
  })

  it('returns MALFORMED_OUTPUT for an id ps should never print', async () => {
    const run = vi.fn<CommandRunner>(async () => okRun('--rm\n'))
    expect(await service(run).list()).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
  })

  it('surfaces engine failures', async () => {
    const svc = service(async () => failRun('Cannot connect to the Docker daemon'))
    expect(await svc.list()).toEqual({ ok: false, code: 'DAEMON_NOT_RUNNING' })
  })
})

describe('ContainerService.act', () => {
  it('rejects ids that could become flags', async () => {
    const run = vi.fn<CommandRunner>()
    expect(await service(run).act({ id: '--privileged', action: 'stop' })).toEqual({
      ok: false,
      code: 'INVALID_INPUT'
    })
    expect(await service(run).act({ id: 'a; rm -rf /', action: 'stop' })).toEqual({
      ok: false,
      code: 'INVALID_INPUT'
    })
    expect(run).not.toHaveBeenCalled()
  })

  it('maps each action to its argv', async () => {
    const run = vi.fn<CommandRunner>(async () => okRun(''))
    const svc = service(run)
    await svc.act({ id: 'web', action: 'start' })
    await svc.act({ id: 'web', action: 'stop' })
    await svc.act({ id: 'web', action: 'restart' })
    await svc.act({ id: 'web', action: 'remove' })
    expect(run.mock.calls.map((c) => c[1])).toEqual([
      ['start', 'web'],
      ['stop', 'web'],
      ['restart', 'web'],
      ['rm', 'web']
    ])
  })

  it('reports CONTAINER_NOT_FOUND when removed mid-action', async () => {
    const svc = service(async () => failRun('Error response from daemon: No such container: web'))
    expect(await svc.act({ id: 'web', action: 'stop' })).toEqual({
      ok: false,
      code: 'CONTAINER_NOT_FOUND'
    })
  })

  it('reports CONTAINER_RUNNING when removing a running container', async () => {
    const svc = service(async () =>
      failRun('Error response from daemon: cannot remove container "/web": container is running')
    )
    expect(await svc.act({ id: 'web', action: 'remove' })).toEqual({
      ok: false,
      code: 'CONTAINER_RUNNING'
    })
  })

  it('refuses a concurrent action on the same container, allows others', async () => {
    let release: (value: RunResult) => void = () => {}
    const run = vi.fn<CommandRunner>((_f, args) =>
      args[1] === 'web'
        ? new Promise<RunResult>((resolve) => {
            release = resolve
          })
        : Promise.resolve(okRun(''))
    )
    const svc = service(run)
    const first = svc.act({ id: 'web', action: 'stop' })
    expect(await svc.act({ id: 'web', action: 'remove' })).toEqual({ ok: false, code: 'BUSY' })
    expect(await svc.act({ id: 'db', action: 'stop' })).toEqual({ ok: true, value: null })
    release(okRun(''))
    expect(await first).toEqual({ ok: true, value: null })
    // lock released afterwards
    run.mockImplementation(async () => okRun(''))
    expect(await svc.act({ id: 'web', action: 'start' })).toEqual({ ok: true, value: null })
  })

  it('releases the lock when the runner throws', async () => {
    const run = vi.fn<CommandRunner>(async () => {
      throw new Error('spawn exploded')
    })
    const svc = service(run)
    expect(await svc.act({ id: 'web', action: 'stop' })).toEqual({ ok: false, code: 'UNKNOWN' })
    run.mockImplementation(async () => okRun(''))
    expect(await svc.act({ id: 'web', action: 'stop' })).toEqual({ ok: true, value: null })
  })

  it('does nothing when there is no engine', async () => {
    const run = vi.fn<CommandRunner>()
    const svc = service(run, { detect: () => ({ ok: false, code: 'WSL_NOT_INSTALLED' }) })
    expect(await svc.act({ id: 'web', action: 'stop' })).toEqual({
      ok: false,
      code: 'WSL_NOT_INSTALLED'
    })
  })
})

describe('ContainerService.setMemoryLimit', () => {
  it('validates the range', async () => {
    const run = vi.fn<CommandRunner>()
    expect(await service(run).setMemoryLimit({ id: 'web', bytes: 1024 })).toEqual({
      ok: false,
      code: 'INVALID_INPUT'
    })
    expect(await service(run).setMemoryLimit({ id: 'web', bytes: 1.5 })).toEqual({
      ok: false,
      code: 'INVALID_INPUT'
    })
    expect(run).not.toHaveBeenCalled()
  })

  it('updates memory and swap together', async () => {
    const run = vi.fn<CommandRunner>(async () => okRun('web'))
    expect(await service(run).setMemoryLimit({ id: 'web', bytes: 268435456 })).toEqual({
      ok: true,
      value: null
    })
    expect(run.mock.calls[0]?.[1]).toEqual([
      'update',
      '--memory',
      '268435456',
      '--memory-swap',
      '268435456',
      'web'
    ])
  })
})

describe('ContainerService.stats', () => {
  it('parses stats and survives an early-ending stream', async () => {
    const ok = service(async () => okRun('{"ID":"a","CPUPerc":"2.5%","MemUsage":"1MiB / 2MiB"}\n'))
    expect(await ok.stats()).toEqual({
      ok: true,
      value: [{ id: 'a', cpuPercent: 2.5, memoryUsage: 1048576, memoryLimit: 2097152 }]
    })
    const ended = service(async () => okRun(''))
    expect(await ended.stats()).toEqual({ ok: true, value: [] })
  })

  it('maps a truncated stats line to MALFORMED_OUTPUT', async () => {
    const svc = service(async () => okRun('{"ID":"a","CPUP'))
    expect(await svc.stats()).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
  })
})

describe('ContainerService.removeStale', () => {
  it('removes each stale container and counts failures', async () => {
    const data = [
      container('old1', { State: { Status: 'exited', FinishedAt: '2026-11-01T00:00:00Z' } }),
      container('old2', { State: { Status: 'exited', FinishedAt: '2026-11-02T00:00:00Z' } })
    ]
    const run: CommandRunner = async (_f, args) => {
      if (args[0] === 'ps') return okRun('old1\nold2')
      if (args[0] === 'inspect') return okRun(JSON.stringify(data))
      return args[1] === 'old2' ? failRun('No such container: old2') : okRun('')
    }
    expect(await service(run).removeStale()).toEqual({ ok: true, value: { removed: 1, failed: 1 } })
  })
})

class FakeStream implements StreamHandle {
  dataListeners: ((chunk: Uint8Array) => void)[] = []
  exitListeners: ((r: { exitCode: number | null; stderr: Uint8Array }) => void)[] = []
  killed = false
  onData(cb: (chunk: Uint8Array) => void): void {
    this.dataListeners.push(cb)
  }
  onExit(cb: (r: { exitCode: number | null; stderr: Uint8Array }) => void): void {
    this.exitListeners.push(cb)
  }
  kill(): void {
    this.killed = true
  }
  emit(s: string | Uint8Array): void {
    for (const l of this.dataListeners) l(typeof s === 'string' ? enc(s) : s)
  }
  exit(exitCode: number | null, stderr = ''): void {
    for (const l of this.exitListeners) l({ exitCode, stderr: enc(stderr) })
  }
}

describe('ContainerService.openLogs', () => {
  function setup(): {
    svc: ContainerService
    stream: FakeStream
    spawn: ReturnType<typeof vi.fn<CommandSpawner>>
  } {
    const stream = new FakeStream()
    const spawn = vi.fn<CommandSpawner>(() => stream)
    const svc = service(vi.fn<CommandRunner>(), { spawn })
    return { svc, stream, spawn }
  }

  it('streams lines with a bounded tail and follow', () => {
    const { svc, stream, spawn } = setup()
    const messages: ContainerLogMessage[] = []
    const opened = svc.openLogs('web', (m) => messages.push(m))
    expect(opened.ok).toBe(true)
    expect(spawn.mock.calls[0]?.[1]).toEqual(['logs', '--follow', '--tail', '500', 'web'])
    stream.emit('one\ntw')
    stream.emit('o\n')
    expect(messages).toEqual([
      { type: 'lines', lines: ['one'] },
      { type: 'lines', lines: ['two'] }
    ])
  })

  it('ends with CONTAINER_NOT_FOUND when the container disappears', () => {
    const { svc, stream } = setup()
    const messages: ContainerLogMessage[] = []
    svc.openLogs('web', (m) => messages.push(m))
    stream.exit(1, 'Error response from daemon: No such container: web')
    expect(messages.at(-1)).toEqual({ type: 'end', code: 'CONTAINER_NOT_FOUND' })
  })

  it('ends cleanly when the container stops and flushes the tail', () => {
    const { svc, stream } = setup()
    const messages: ContainerLogMessage[] = []
    svc.openLogs('web', (m) => messages.push(m))
    stream.emit('last words')
    stream.exit(0)
    expect(messages).toEqual([
      { type: 'lines', lines: ['last words'] },
      { type: 'end', code: null }
    ])
  })

  it('cancelling kills the process and emits nothing afterwards', () => {
    const { svc, stream } = setup()
    const messages: ContainerLogMessage[] = []
    const opened = svc.openLogs('web', (m) => messages.push(m))
    if (!opened.ok) throw new Error('expected ok')
    opened.value.close()
    expect(stream.killed).toBe(true)
    stream.emit('late\n')
    stream.exit(null)
    expect(messages).toEqual([])
    opened.value.close() // idempotent
  })

  it('rejects invalid ids and missing engines without spawning', () => {
    const { svc, spawn } = setup()
    expect(svc.openLogs('-f', () => {})).toEqual({ ok: false, code: 'INVALID_INPUT' })
    const none = service(vi.fn<CommandRunner>(), {
      detect: () => ({ ok: false, code: 'ENGINE_NOT_FOUND' }),
      spawn
    })
    expect(none.openLogs('web', () => {})).toEqual({ ok: false, code: 'ENGINE_NOT_FOUND' })
    expect(spawn).not.toHaveBeenCalled()
  })

  it('maps a spawn failure', () => {
    const svc = service(vi.fn<CommandRunner>(), {
      spawn: () => {
        throw Object.assign(new Error('nope'), { code: 'ENOENT' })
      }
    })
    expect(svc.openLogs('web', () => {})).toEqual({ ok: false, code: 'ENGINE_NOT_FOUND' })
  })

  it('closeAll kills every open stream', () => {
    const { svc, stream } = setup()
    svc.openLogs('web', () => {})
    svc.closeAllLogs()
    expect(stream.killed).toBe(true)
  })
})
