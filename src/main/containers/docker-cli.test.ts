import { describe, expect, it } from 'vitest'
import { classifyFailure, decodeOutput, parseInspect, parseSize, parseStats } from './docker-cli'

const enc = (s: string): Uint8Array => new TextEncoder().encode(s)

describe('classifyFailure', () => {
  const base = { exitCode: 1, stderr: '', timedOut: false }

  it('maps timeouts', () => {
    expect(classifyFailure({ ...base, timedOut: true }, 'docker')).toBe('TIMEOUT')
  })

  it('maps a missing executable', () => {
    expect(classifyFailure({ ...base, spawnError: 'ENOENT' }, 'docker')).toBe('ENGINE_NOT_FOUND')
    expect(classifyFailure({ ...base, spawnError: 'ENOENT' }, 'wsl')).toBe('WSL_NOT_INSTALLED')
  })

  it('maps socket permission denied', () => {
    const stderr =
      'permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock'
    expect(classifyFailure({ ...base, stderr }, 'docker')).toBe('PERMISSION_DENIED')
  })

  it('maps a stopped daemon, and a stopped colima', () => {
    const stderr =
      'Cannot connect to the Docker daemon at unix:///x.sock. Is the docker daemon running?'
    expect(classifyFailure({ ...base, stderr }, 'docker')).toBe('DAEMON_NOT_RUNNING')
    expect(classifyFailure({ ...base, stderr }, 'colima')).toBe('COLIMA_STOPPED')
    expect(
      classifyFailure(
        {
          ...base,
          stderr:
            'error during connect: open //./pipe/docker_engine: The system cannot find the file specified.'
        },
        'docker-desktop'
      )
    ).toBe('DAEMON_NOT_RUNNING')
  })

  it('maps WSL without distributions and docker missing inside WSL', () => {
    expect(
      classifyFailure(
        { ...base, stderr: 'Windows Subsystem for Linux has no installed distributions.' },
        'wsl'
      )
    ).toBe('WSL_NOT_RUNNING')
    expect(
      classifyFailure({ ...base, exitCode: 127, stderr: '/bin/sh: docker: not found' }, 'wsl')
    ).toBe('ENGINE_NOT_FOUND')
    expect(
      classifyFailure(
        { ...base, stderr: 'The Windows Subsystem for Linux optional component is not enabled.' },
        'wsl'
      )
    ).toBe('WSL_NOT_INSTALLED')
  })

  it('maps a container removed mid-action', () => {
    expect(
      classifyFailure(
        { ...base, stderr: 'Error response from daemon: No such container: abc' },
        'docker'
      )
    ).toBe('CONTAINER_NOT_FOUND')
    expect(classifyFailure({ ...base, stderr: 'Error: No such object: abc' }, 'docker')).toBe(
      'CONTAINER_NOT_FOUND'
    )
  })

  it('maps removing a running container', () => {
    const stderr =
      'Error response from daemon: cannot remove container "/web": container is running: stop the container before removing or force remove'
    expect(classifyFailure({ ...base, stderr }, 'docker')).toBe('CONTAINER_RUNNING')
  })

  it('falls back to UNKNOWN', () => {
    expect(classifyFailure({ ...base, stderr: 'boom' }, 'docker')).toBe('UNKNOWN')
  })
})

describe('decodeOutput', () => {
  it('replaces invalid UTF-8 instead of throwing', () => {
    const out = decodeOutput(new Uint8Array([0x6f, 0x6b, 0xff, 0xfe, 0x21]))
    expect(out).toBe('ok��!')
  })

  it('decodes UTF-16LE output from wsl.exe', () => {
    const buf = new Uint8Array(Buffer.from('No distributions', 'utf16le'))
    expect(decodeOutput(buf)).toBe('No distributions')
  })
})

const inspectFixture = [
  {
    Id: 'a'.repeat(64),
    Name: '/shop-web-1',
    Created: '2026-12-01T10:00:00Z',
    Config: {
      Image: 'nginx:1.27',
      Labels: { 'com.docker.compose.project': 'shop', 'com.docker.compose.service': 'web' }
    },
    State: { Status: 'running', FinishedAt: '0001-01-01T00:00:00Z' },
    HostConfig: { Memory: 268435456 },
    NetworkSettings: {
      Ports: {
        '80/tcp': [
          { HostIp: '0.0.0.0', HostPort: '8080' },
          { HostIp: '::', HostPort: '8080' }
        ],
        '443/tcp': null
      }
    }
  },
  {
    Id: 'b'.repeat(64),
    Name: '/old-redis',
    Created: '2026-10-01T10:00:00Z',
    Config: { Image: 'redis:7', Labels: null },
    State: { Status: 'exited', FinishedAt: '2026-11-01T10:00:00.123456789Z' },
    HostConfig: { Memory: 0 },
    NetworkSettings: { Ports: {} }
  }
]

describe('parseInspect', () => {
  it('maps inspect JSON into summaries', () => {
    const result = parseInspect(JSON.stringify(inspectFixture))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.value[0]).toEqual({
      id: 'a'.repeat(64),
      name: 'shop-web-1',
      image: 'nginx:1.27',
      state: 'running',
      project: 'shop',
      service: 'web',
      finishedAt: null,
      createdAt: '2026-12-01T10:00:00Z',
      memoryLimit: 268435456,
      ports: ['8080→80/tcp']
    })
    expect(result.value[1]).toMatchObject({
      name: 'old-redis',
      project: null,
      service: null,
      state: 'exited',
      finishedAt: '2026-11-01T10:00:00.123456789Z'
    })
  })

  it('rejects malformed JSON', () => {
    expect(parseInspect('{not json')).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
    expect(parseInspect('{"a":1}')).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
    expect(parseInspect('[{"Name":"/x"}]')).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
  })

  it('maps unknown states to dead instead of failing', () => {
    const odd = [{ ...inspectFixture[1], State: { Status: 'weird', FinishedAt: '' } }]
    const result = parseInspect(JSON.stringify(odd))
    expect(result.ok && result.value[0]?.state).toBe('dead')
  })
})

describe('parseSize', () => {
  it('parses docker human sizes', () => {
    expect(parseSize('12.5MiB')).toBe(13107200)
    expect(parseSize('1.5GiB')).toBe(1610612736)
    expect(parseSize('2kB')).toBe(2000)
    expect(parseSize('0B')).toBe(0)
    expect(parseSize('--')).toBe(0)
  })
})

describe('parseStats', () => {
  it('parses one JSON object per line', () => {
    const out = [
      JSON.stringify({ ID: 'abc', CPUPerc: '1.25%', MemUsage: '12.5MiB / 256MiB' }),
      JSON.stringify({ ID: 'def', CPUPerc: '--', MemUsage: '-- / --' }),
      ''
    ].join('\n')
    expect(parseStats(out)).toEqual({
      ok: true,
      value: [
        { id: 'abc', cpuPercent: 1.25, memoryUsage: 13107200, memoryLimit: 268435456 },
        { id: 'def', cpuPercent: 0, memoryUsage: 0, memoryLimit: 0 }
      ]
    })
  })

  it('treats an empty stream (nothing running, or ended early) as no stats', () => {
    expect(parseStats('')).toEqual({ ok: true, value: [] })
    expect(parseStats('\n\n')).toEqual({ ok: true, value: [] })
  })

  it('rejects malformed lines', () => {
    expect(parseStats('{"ID":"abc","CPUPer')).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
    expect(parseStats('{"CPUPerc":"1%"}')).toEqual({ ok: false, code: 'MALFORMED_OUTPUT' })
  })

  it('accepts a UTF-8 decoded buffer', () => {
    expect(decodeOutput(enc('x'))).toBe('x')
  })
})
