import type { ContainerEngineKind, ContainerErrorCode, ContainerHostOs } from '@shared/types'

/** How to invoke the Docker CLI for the detected engine (argv prefix, never a shell). */
export type EngineCommand = {
  kind: ContainerEngineKind
  file: string
  prefix: string[]
  env: Record<string, string>
}

export type DetectResult =
  | { ok: true; command: EngineCommand }
  | { ok: false; code: ContainerErrorCode }

export type DetectDeps = {
  platform: ContainerHostOs
  env: Record<string, string | undefined>
  home: string
  exists: (path: string) => boolean
}

function joinPath(platform: ContainerHostOs, dir: string, name: string): string {
  const sep = platform === 'win32' ? '\\' : '/'
  return dir.endsWith(sep) ? `${dir}${name}` : `${dir}${sep}${name}`
}

function pathDirs(deps: DetectDeps): string[] {
  const raw = deps.env.PATH ?? deps.env.Path ?? ''
  const delimiter = deps.platform === 'win32' ? ';' : ':'
  return raw.split(delimiter).filter(Boolean)
}

function findBinary(deps: DetectDeps, name: string, extraDirs: string[]): string | null {
  for (const dir of [...pathDirs(deps), ...extraDirs]) {
    const candidate = joinPath(deps.platform, dir, name)
    if (deps.exists(candidate)) return candidate
  }
  return null
}

function unixCommand(file: string, kind: ContainerEngineKind, socket: string): EngineCommand {
  return { kind, file, prefix: [], env: { DOCKER_HOST: `unix://${socket}` } }
}

function detectDarwin(deps: DetectDeps): DetectResult {
  const extra = [
    '/opt/homebrew/bin',
    '/usr/local/bin',
    `${deps.home}/.orbstack/bin`,
    '/Applications/Docker.app/Contents/Resources/bin'
  ]
  const cli = findBinary(deps, 'docker', extra)
  if (!cli) return { ok: false, code: 'ENGINE_NOT_FOUND' }
  const host = deps.env.DOCKER_HOST
  if (host)
    return {
      ok: true,
      command: { kind: 'custom', file: cli, prefix: [], env: { DOCKER_HOST: host } }
    }
  const sockets: [string, ContainerEngineKind][] = [
    [`${deps.home}/.colima/default/docker.sock`, 'colima'],
    [`${deps.home}/.orbstack/run/docker.sock`, 'orbstack'],
    [`${deps.home}/.docker/run/docker.sock`, 'docker-desktop'],
    ['/var/run/docker.sock', 'docker']
  ]
  for (const [socket, kind] of sockets) {
    if (deps.exists(socket)) return { ok: true, command: unixCommand(cli, kind, socket) }
  }
  const colima = findBinary(deps, 'colima', ['/opt/homebrew/bin', '/usr/local/bin'])
  return { ok: false, code: colima ? 'COLIMA_STOPPED' : 'DAEMON_NOT_RUNNING' }
}

function detectLinux(deps: DetectDeps): DetectResult {
  const cli = findBinary(deps, 'docker', ['/usr/bin', '/usr/local/bin', '/snap/bin'])
  if (!cli) return { ok: false, code: 'ENGINE_NOT_FOUND' }
  const host = deps.env.DOCKER_HOST
  if (host)
    return {
      ok: true,
      command: { kind: 'custom', file: cli, prefix: [], env: { DOCKER_HOST: host } }
    }
  const sockets = ['/var/run/docker.sock']
  if (deps.env.XDG_RUNTIME_DIR) sockets.push(`${deps.env.XDG_RUNTIME_DIR}/docker.sock`)
  for (const socket of sockets) {
    if (deps.exists(socket)) return { ok: true, command: unixCommand(cli, 'docker', socket) }
  }
  return { ok: false, code: 'DAEMON_NOT_RUNNING' }
}

function detectWindows(deps: DetectDeps): DetectResult {
  const programFiles = deps.env.ProgramFiles ?? 'C:\\Program Files'
  const cli = findBinary(deps, 'docker.exe', [`${programFiles}\\Docker\\Docker\\resources\\bin`])
  if (cli) return { ok: true, command: { kind: 'docker-desktop', file: cli, prefix: [], env: {} } }
  const systemRoot = deps.env.SystemRoot ?? deps.env.SYSTEMROOT ?? 'C:\\Windows'
  const wsl = `${systemRoot}\\System32\\wsl.exe`
  if (deps.exists(wsl)) {
    return { ok: true, command: { kind: 'wsl', file: wsl, prefix: ['-e', 'docker'], env: {} } }
  }
  return { ok: false, code: 'WSL_NOT_INSTALLED' }
}

/** Picks the local Docker-compatible engine; pure (fs and env injected). */
export function detectEngine(deps: DetectDeps): DetectResult {
  if (deps.platform === 'darwin') return detectDarwin(deps)
  if (deps.platform === 'win32') return detectWindows(deps)
  return detectLinux(deps)
}
