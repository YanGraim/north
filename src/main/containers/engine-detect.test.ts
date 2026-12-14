import { describe, expect, it } from 'vitest'
import { type DetectDeps, detectEngine } from './engine-detect'

function deps(overrides: Partial<DetectDeps> & { files?: string[] }): DetectDeps {
  const files = new Set(overrides.files ?? [])
  return {
    platform: 'darwin',
    env: {},
    home: '/Users/dev',
    exists: (path) => files.has(path),
    ...overrides
  }
}

describe('detectEngine — macOS', () => {
  it('reports ENGINE_NOT_FOUND when there is no docker CLI', () => {
    expect(detectEngine(deps({ files: [] }))).toEqual({ ok: false, code: 'ENGINE_NOT_FOUND' })
  })

  it('finds the Homebrew CLI even though GUI apps miss the shell PATH', () => {
    const result = detectEngine(
      deps({ files: ['/opt/homebrew/bin/docker', '/Users/dev/.colima/default/docker.sock'] })
    )
    expect(result).toEqual({
      ok: true,
      command: {
        kind: 'colima',
        file: '/opt/homebrew/bin/docker',
        prefix: [],
        env: { DOCKER_HOST: 'unix:///Users/dev/.colima/default/docker.sock' }
      }
    })
  })

  it('reports COLIMA_STOPPED when colima is installed but its socket is gone', () => {
    const result = detectEngine(
      deps({ files: ['/opt/homebrew/bin/docker', '/opt/homebrew/bin/colima'] })
    )
    expect(result).toEqual({ ok: false, code: 'COLIMA_STOPPED' })
  })

  it('reports DAEMON_NOT_RUNNING with a CLI but no socket and no colima', () => {
    const result = detectEngine(deps({ files: ['/usr/local/bin/docker'] }))
    expect(result).toEqual({ ok: false, code: 'DAEMON_NOT_RUNNING' })
  })

  it('prefers colima, then OrbStack, then Docker Desktop', () => {
    const orb = detectEngine(
      deps({
        files: [
          '/usr/local/bin/docker',
          '/Users/dev/.orbstack/run/docker.sock',
          '/Users/dev/.docker/run/docker.sock'
        ]
      })
    )
    expect(orb.ok && orb.command.kind).toBe('orbstack')
    const desktop = detectEngine(
      deps({ files: ['/usr/local/bin/docker', '/Users/dev/.docker/run/docker.sock'] })
    )
    expect(desktop.ok && desktop.command.kind).toBe('docker-desktop')
  })

  it('honours DOCKER_HOST from the environment as a custom engine', () => {
    const result = detectEngine(
      deps({ env: { DOCKER_HOST: 'tcp://10.0.0.5:2376' }, files: ['/usr/local/bin/docker'] })
    )
    expect(result).toEqual({
      ok: true,
      command: {
        kind: 'custom',
        file: '/usr/local/bin/docker',
        prefix: [],
        env: { DOCKER_HOST: 'tcp://10.0.0.5:2376' }
      }
    })
  })

  it('uses a CLI from PATH', () => {
    const result = detectEngine(
      deps({
        env: { PATH: '/nix/bin:/other' },
        files: ['/nix/bin/docker', '/var/run/docker.sock']
      })
    )
    expect(result.ok && result.command.file).toBe('/nix/bin/docker')
  })
})

describe('detectEngine — Linux', () => {
  it('uses the native socket', () => {
    const result = detectEngine(
      deps({
        platform: 'linux',
        home: '/home/dev',
        files: ['/usr/bin/docker', '/var/run/docker.sock']
      })
    )
    expect(result).toEqual({
      ok: true,
      command: {
        kind: 'docker',
        file: '/usr/bin/docker',
        prefix: [],
        env: { DOCKER_HOST: 'unix:///var/run/docker.sock' }
      }
    })
  })

  it('falls back to the rootless socket', () => {
    const result = detectEngine(
      deps({
        platform: 'linux',
        env: { XDG_RUNTIME_DIR: '/run/user/1000' },
        files: ['/usr/bin/docker', '/run/user/1000/docker.sock']
      })
    )
    expect(result.ok && result.command.env.DOCKER_HOST).toBe('unix:///run/user/1000/docker.sock')
  })

  it('reports ENGINE_NOT_FOUND without the CLI', () => {
    expect(detectEngine(deps({ platform: 'linux', files: ['/var/run/docker.sock'] }))).toEqual({
      ok: false,
      code: 'ENGINE_NOT_FOUND'
    })
  })

  it('reports DAEMON_NOT_RUNNING without any socket', () => {
    expect(detectEngine(deps({ platform: 'linux', files: ['/usr/bin/docker'] }))).toEqual({
      ok: false,
      code: 'DAEMON_NOT_RUNNING'
    })
  })
})

describe('detectEngine — Windows', () => {
  const win = (files: string[], env: Record<string, string> = {}): DetectDeps =>
    deps({
      platform: 'win32',
      home: 'C:\\Users\\dev',
      env: { SystemRoot: 'C:\\Windows', ProgramFiles: 'C:\\Program Files', ...env },
      files
    })

  it('uses Docker Desktop CLI (npipe) when installed', () => {
    const result = detectEngine(
      win(['C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe'])
    )
    expect(result).toEqual({
      ok: true,
      command: {
        kind: 'docker-desktop',
        file: 'C:\\Program Files\\Docker\\Docker\\resources\\bin\\docker.exe',
        prefix: [],
        env: {}
      }
    })
  })

  it('goes through WSL without Docker Desktop', () => {
    const result = detectEngine(win(['C:\\Windows\\System32\\wsl.exe']))
    expect(result).toEqual({
      ok: true,
      command: {
        kind: 'wsl',
        file: 'C:\\Windows\\System32\\wsl.exe',
        prefix: ['-e', 'docker'],
        env: {}
      }
    })
  })

  it('reports WSL_NOT_INSTALLED with neither', () => {
    expect(detectEngine(win([]))).toEqual({ ok: false, code: 'WSL_NOT_INSTALLED' })
  })

  it('finds docker.exe on PATH (semicolon separated)', () => {
    const result = detectEngine(win(['D:\\tools\\docker.exe'], { PATH: 'C:\\x;D:\\tools' }))
    expect(result.ok && result.command.file).toBe('D:\\tools\\docker.exe')
  })
})
