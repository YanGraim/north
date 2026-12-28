import { type ChildProcess, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, posix, win32 } from 'node:path'
import { Duplex } from 'node:stream'
import { TELEPORT_AUTH_PATTERN } from '@shared/types'

/**
 * Teleport through the official `tsh` already installed on this computer
 * (IDEIA-028). North never ships or downloads `tsh`: its Community license
 * restricts who may use it. Each proxy gets its own TELEPORT_HOME under
 * North's data folder, apart from the user's `~/.tsh`.
 */

export type TshEnv = {
  /** North's data folder (app.getPath('userData')). */
  dataDir: string
  /** Optional path chosen by the user; otherwise PATH and the usual install folders. */
  tshPath?: string | null
  platform?: NodeJS.Platform
  env?: NodeJS.ProcessEnv
}

const EXE = (platform: NodeJS.Platform) => (platform === 'win32' ? 'tsh.exe' : 'tsh')

/** Where `tsh` usually lands per system, after PATH. */
export function tshCandidates(platform: NodeJS.Platform, env: NodeJS.ProcessEnv): string[] {
  const path = platform === 'win32' ? win32 : posix
  const home = env.USERPROFILE ?? env.HOME ?? homedir()
  const fromPath = (env.PATH ?? env.Path ?? '')
    .split(platform === 'win32' ? ';' : ':')
    .filter(Boolean)
    .map((dir) => path.join(dir, EXE(platform)))
  const extra =
    platform === 'darwin'
      ? [
          '/Applications/tsh.app/Contents/MacOS/tsh',
          path.join(home, 'Applications/tsh.app/Contents/MacOS/tsh'),
          '/usr/local/bin/tsh',
          '/opt/homebrew/bin/tsh'
        ]
      : platform === 'win32'
        ? [
            path.join(env.ProgramFiles ?? 'C:\\Program Files', 'Teleport', 'tsh.exe'),
            path.join(
              env.LOCALAPPDATA ?? path.join(home, 'AppData', 'Local'),
              'Teleport',
              'tsh.exe'
            )
          ]
        : ['/usr/local/bin/tsh', '/usr/bin/tsh', '/opt/teleport/system/bin/tsh']
  return [...fromPath, ...extra]
}

export function findTsh(opts: TshEnv): string | null {
  if (opts.tshPath && existsSync(opts.tshPath)) return opts.tshPath
  const platform = opts.platform ?? process.platform
  return tshCandidates(platform, opts.env ?? process.env).find((p) => existsSync(p)) ?? null
}

export class TshMissingError extends Error {
  constructor() {
    super(
      'Teleport: o tsh não foi encontrado neste computador. Instale o cliente do Teleport (goteleport.com/download) e tente de novo.'
    )
  }
}

/** tsh fell back to a local password, which needs a terminal North doesn't have (BUG-009). */
export class TeleportPasswordLoginError extends Error {
  constructor() {
    super(
      'Teleport: este bastion pediu login por senha, que o North não faz. Edite a conexão e informe o "Conector de login (SSO)", ex.: entra.'
    )
  }
}

/** `bastion.example.com:443` from what the user typed (URL or host[:port]). */
export function normalizeProxy(input: string): string {
  const raw = input.trim().replace(/\/+$/, '')
  const host = raw.replace(/^https?:\/\//i, '').split('/')[0] ?? ''
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) throw new Error('Endereço do Teleport inválido')
  return host.includes(':') ? host : `${host}:443`
}

export function teleportHome(dataDir: string, proxy: string): string {
  return join(dataDir, 'teleport', proxy.replace(/[^a-z0-9.-]/gi, '_'))
}

export class Tsh {
  constructor(
    private readonly bin: string,
    private readonly home: string,
    readonly proxy: string,
    private readonly baseEnv: NodeJS.ProcessEnv = process.env
  ) {}

  static async open(opts: TshEnv, proxyInput: string): Promise<Tsh> {
    const bin = findTsh(opts)
    if (!bin) throw new TshMissingError()
    const proxy = normalizeProxy(proxyInput)
    const home = teleportHome(opts.dataDir, proxy)
    await mkdir(home, { recursive: true, mode: 0o700 })
    return new Tsh(bin, home, proxy, opts.env ?? process.env)
  }

  private env(): NodeJS.ProcessEnv {
    return { ...this.baseEnv, TELEPORT_HOME: this.home, TELEPORT_PROXY: this.proxy }
  }

  /** Development clusters with a self-signed certificate only (never set by the app). */
  private get insecure(): string[] {
    return this.baseEnv.NORTH_TELEPORT_INSECURE === '1' ? ['--insecure'] : []
  }

  spawn(args: string[]): ChildProcess {
    args = [...this.insecure, ...args]
    return spawn(this.bin, args, {
      env: this.env(),
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true
    })
  }

  /** Runs to the end; rejects with tsh's own message on a non-zero exit. */
  run(args: string[], timeoutMs = 30_000): Promise<string> {
    return new Promise((resolve, reject) => {
      const child = this.spawn(args)
      let out = ''
      let err = ''
      const timer = setTimeout(() => child.kill(), timeoutMs)
      child.stdout?.on('data', (d) => (out += d))
      child.stderr?.on('data', (d) => (err += d))
      child.on('error', (e) => {
        clearTimeout(timer)
        reject(e)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve(out)
        else reject(new Error(cleanTshError(err || out) || `tsh saiu com código ${code}`))
      })
    })
  }

  async status(): Promise<TeleportProfile | null> {
    let raw: string
    try {
      raw = await this.run(['status', '--format=json', `--proxy=${this.proxy}`])
    } catch {
      return null
    }
    return parseTshStatus(raw)
  }

  async nodes(): Promise<TeleportNode[]> {
    return parseTshNodes(await this.run(['ls', '--format=json', `--proxy=${this.proxy}`], 60_000))
  }

  async logout(): Promise<void> {
    await this.run(['logout', `--proxy=${this.proxy}`]).catch(() => undefined)
  }

  /**
   * `tsh login --browser=none`: tsh prints a local URL and waits for the
   * browser to come back. The URL is handed to `openUrl` and never logged.
   * `auth` is the login connector; null leaves the choice to the cluster.
   */
  login(
    auth: string | null,
    openUrl: (url: string) => void,
    signal?: AbortSignal,
    timeoutMs = 5 * 60_000
  ): Promise<void> {
    if (auth && !TELEPORT_AUTH_PATTERN.test(auth)) {
      return Promise.reject(new Error('Teleport: conector de login (SSO) inválido'))
    }
    return new Promise((resolve, reject) => {
      const args = ['login', `--proxy=${this.proxy}`, '--browser=none']
      if (auth) args.push(`--auth=${auth}`)
      const child = this.spawn(args)
      child.stdin?.end()
      let opened = false
      let tail = ''
      const onData = (d: Buffer) => {
        const text = d.toString()
        tail = (tail + text).slice(-4000)
        const url = text.match(/https?:\/\/(?:127\.0\.0\.1|localhost):\d+\/\S+/)?.[0]
        if (url && !opened) {
          opened = true
          openUrl(url)
        }
      }
      child.stdout?.on('data', onData)
      child.stderr?.on('data', onData)
      const stop = (error: Error) => {
        child.kill()
        reject(error)
      }
      const timer = setTimeout(
        () => stop(new Error('Teleport: o login não foi concluído a tempo')),
        timeoutMs
      )
      signal?.addEventListener('abort', () => stop(new Error('Teleport: login cancelado')), {
        once: true
      })
      child.on('error', (e) => {
        clearTimeout(timer)
        reject(e)
      })
      child.on('close', (code) => {
        clearTimeout(timer)
        if (code === 0) resolve()
        else if (!signal?.aborted) {
          reject(
            /cannot perform password login without a terminal/i.test(tail)
              ? new TeleportPasswordLoginError()
              : new Error(
                  cleanTshError(tail.replace(/https?:\/\/\S+/g, '')) || 'Teleport: login falhou'
                )
          )
        }
      })
    })
  }

  /** Paths of this login's SSH key and certificate, from `tsh config`. */
  async keyFiles(): Promise<{ key: string; cert: string; knownHosts: string | null }> {
    const out = await this.run(['config', `--proxy=${this.proxy}`])
    const pick = (name: string) =>
      out.match(new RegExp(`^\\s*${name}\\s+"?([^"\\n]+?)"?\\s*$`, 'mi'))?.[1] ?? null
    const key = pick('IdentityFile')
    const cert = pick('CertificateFile')
    if (!key || !cert) throw new Error('Teleport: faça login de novo (certificado não encontrado)')
    return { key, cert, knownHosts: pick('UserKnownHostsFile') }
  }

  async material(): Promise<TeleportKeyMaterial> {
    const files = await this.keyFiles()
    const [key, cert, knownHosts] = await Promise.all([
      readFile(files.key, 'utf8'),
      readFile(files.cert, 'utf8'),
      files.knownHosts ? readFile(files.knownHosts, 'utf8').catch(() => '') : Promise.resolve('')
    ])
    return { privateKey: key, certificate: cert, knownHosts }
  }

  /**
   * `tsh proxy ssh` as the SSH connection's socket (like OpenSSH's
   * ProxyCommand). Closing the stream ends the process.
   */
  transport(cluster: string, login: string, node: string): Duplex {
    const child = this.spawn([
      'proxy',
      'ssh',
      `--cluster=${cluster}`,
      `--proxy=${this.proxy}`,
      `${login}@${node}:0`
    ])
    let err = ''
    child.stderr?.on('data', (d) => (err = (err + d).slice(-2000)))
    const sock = new Duplex({
      read() {},
      write(chunk, _enc, cb) {
        if (!child.stdin?.writable)
          return cb(new Error(cleanTshError(err) || 'Teleport: túnel fechado'))
        child.stdin.write(chunk, cb)
      },
      final(cb) {
        child.stdin?.end()
        cb()
      },
      destroy(error, cb) {
        child.kill()
        cb(error)
      }
    })
    child.stdout?.on('data', (d) => sock.push(d))
    child.stdout?.on('end', () => sock.push(null))
    child.on('error', (e) => sock.destroy(e))
    child.on('close', (code) => {
      if (code && code !== 0)
        sock.destroy(new Error(cleanTshError(err) || `Teleport: túnel saiu com código ${code}`))
    })
    return sock
  }
}

export type TeleportKeyMaterial = { privateKey: string; certificate: string; knownHosts: string }

export type TeleportProfile = {
  user: string
  cluster: string
  logins: string[]
  validUntil: string | null
  extensions: string[]
}

export type TeleportNode = { id: string; hostname: string; labels: Record<string, string> }

export function parseTshStatus(raw: string): TeleportProfile | null {
  let data: Record<string, unknown>
  try {
    data = JSON.parse(raw) as Record<string, unknown>
  } catch {
    return null
  }
  const active = (data.active ?? data) as Record<string, unknown> | undefined
  if (!active || typeof active !== 'object') return null
  const user = String(active.username ?? active.user ?? '')
  if (!user) return null
  const list = (v: unknown) => (Array.isArray(v) ? v.map(String) : [])
  return {
    user,
    cluster: String(active.cluster ?? ''),
    logins: list(active.logins),
    validUntil: active.valid_until ? String(active.valid_until) : null,
    extensions: list(active.extensions)
  }
}

export function parseTshNodes(raw: string): TeleportNode[] {
  const data = JSON.parse(raw) as unknown
  if (!Array.isArray(data)) return []
  return data
    .map((n) => {
      const node = n as {
        metadata?: { name?: string; labels?: Record<string, string> }
        spec?: { hostname?: string }
      }
      return {
        id: String(node.metadata?.name ?? ''),
        hostname: String(node.spec?.hostname ?? node.metadata?.name ?? ''),
        labels: node.metadata?.labels ?? {}
      }
    })
    .filter((n) => n.id && n.hostname)
    .sort((a, b) => a.hostname.localeCompare(b.hostname))
}

/** tsh's error without its "ERROR:" prefix, ANSI colors or callback URLs. */
const ANSI_COLOR = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')

export function cleanTshError(text: string): string {
  return text
    .replace(ANSI_COLOR, '')
    .replace(/^ERROR:\s*/gim, '')
    .replace(/https?:\/\/(127\.0\.0\.1|localhost)\S*/g, '')
    .trim()
    .split('\n')
    .filter(Boolean)
    .slice(-3)
    .join(' ')
}

/** Expiry with a margin: a certificate about to expire counts as expired. */
export function isProfileValid(
  profile: TeleportProfile | null,
  now = Date.now(),
  marginMs = 5 * 60_000
): boolean {
  if (!profile?.validUntil) return Boolean(profile)
  const until = Date.parse(profile.validUntil)
  return Number.isFinite(until) ? until - now > marginMs : true
}
