import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import {
  chmodSync,
  copyFileSync,
  createWriteStream,
  mkdirSync,
  mkdtempSync,
  renameSync,
  rmSync
} from 'node:fs'
import { dirname, join } from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { WestInstallFailure } from '@shared/ipc'
import { parse } from 'yaml'
import { z } from 'zod'

/** Holds only the installers of West. Fixed: nothing on the screen or in a file can change it. */
export const WEST_RELEASES = 'https://github.com/juancarlo99/west-releases/releases'
const BUNDLE_ID = 'br.west.ide'
const LIST_TIMEOUT_MS = 10_000
/** Without a single byte for this long, the download is considered lost. */
const STALL_MS = 30_000
const INSTALL_TIMEOUT_MS = 5 * 60_000
const MAX_BYTES = 1024 ** 3

export class WestInstallError extends Error {
  constructor(
    readonly reason: WestInstallFailure,
    cause?: unknown
  ) {
    super(`west install: ${reason}`, { cause })
  }
}

type Build = { list: string; file: RegExp }
const BUILDS: Record<string, Build> = {
  'win32-x64': { list: 'latest.yml', file: /^West-Instalador-\d+\.\d+\.\d+\.exe$/ },
  'darwin-arm64': { list: 'latest-mac.yml', file: /^West-\d+\.\d+\.\d+-arm64-mac\.zip$/ },
  'linux-x64': { list: 'latest-linux.yml', file: /^West-\d+\.\d+\.\d+\.AppImage$/ }
}

const ListSchema = z.object({
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  files: z.array(
    z.object({
      url: z.string(),
      sha512: z.string().regex(/^[A-Za-z0-9+/]{86}==$/),
      size: z.number().int().positive().max(MAX_BYTES)
    })
  )
})

export type WestRelease = { version: string; name: string; size: number; sha512: string }
export type Fetch = (url: string, init: { signal: AbortSignal }) => Promise<Response>

/** The newest West for this computer, or null when there is none for it. */
export async function readWestRelease(
  fetch: Fetch,
  platform: NodeJS.Platform,
  arch: string
): Promise<WestRelease | null> {
  const build = BUILDS[`${platform}-${arch}`]
  if (!build) return null
  const response = await fetch(`${WEST_RELEASES}/latest/download/${build.list}`, {
    signal: AbortSignal.timeout(LIST_TIMEOUT_MS)
  })
  if (!response.ok) throw new Error(`west releases: ${response.status}`)
  const { version, files } = ListSchema.parse(parse(await response.text()))
  const file = files.find(({ url }) => build.file.test(url))
  return file ? { version, name: file.url, size: file.size, sha512: file.sha512 } : null
}

/** Saves the file in the folder. It only returns when every byte is the published one. */
export async function downloadWest(
  fetch: Fetch,
  release: WestRelease,
  folder: string,
  signal: AbortSignal,
  onProgress: (percent: number) => void
): Promise<string> {
  const path = join(folder, release.name)
  const stalled = new AbortController()
  const stop = AbortSignal.any([signal, stalled.signal])
  let timer = setTimeout(() => stalled.abort(), STALL_MS)
  try {
    const url = `${WEST_RELEASES}/download/v${release.version}/${release.name}`
    const response = await fetch(url, { signal: stop })
    if (!response.ok || !response.body) throw new Error(`west download: ${response.status}`)
    const hash = createHash('sha512')
    let received = 0
    let shown = 0
    await pipeline(
      Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]),
      async function* (source: AsyncIterable<Uint8Array>) {
        for await (const chunk of source) {
          clearTimeout(timer)
          timer = setTimeout(() => stalled.abort(), STALL_MS)
          received += chunk.length
          if (received > release.size) throw new WestInstallError('changed')
          hash.update(chunk)
          const percent = Math.floor((received / release.size) * 100)
          if (percent > shown) {
            shown = percent
            onProgress(percent)
          }
          yield chunk
        }
      },
      createWriteStream(path, { flags: 'wx', mode: 0o600 }),
      { signal: stop }
    )
    if (received !== release.size || hash.digest('base64') !== release.sha512) {
      throw new WestInstallError('changed')
    }
    return path
  } catch (error) {
    if (signal.aborted) throw new WestInstallError('cancelled')
    if (error instanceof WestInstallError) throw error
    const full = (error as NodeJS.ErrnoException).code === 'ENOSPC'
    throw new WestInstallError(full ? 'space' : 'download', error)
  } finally {
    clearTimeout(timer)
  }
}

/** Never through a shell: the paths go as they are. */
function run(command: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: INSTALL_TIMEOUT_MS,
      windowsHide: true
    })
    let output = ''
    child.stdout.on('data', (chunk) => {
      output += chunk
    })
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) resolve(output.trim())
      else reject(new Error(`${command}: ${code}`))
    })
  })
}

async function installOnMac(file: string, folders: string[]): Promise<void> {
  let failure: unknown
  for (const folder of folders) {
    let temp: string | null = null
    try {
      mkdirSync(folder, { recursive: true })
      // Beside the final place, so the last step is only a change of name.
      temp = mkdtempSync(join(folder, '.west-'))
      const app = join(temp, 'West.app')
      await run('/usr/bin/ditto', ['-xk', file, temp])
      await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', app])
      const plist = join(app, 'Contents', 'Info.plist')
      const id = await run('/usr/bin/plutil', ['-extract', 'CFBundleIdentifier', 'raw', plist])
      if (id !== BUNDLE_ID) throw new Error(`unexpected app: ${id}`)
      renameSync(app, join(folder, 'West.app'))
      return
    } catch (error) {
      failure = error
    } finally {
      if (temp) rmSync(temp, { recursive: true, force: true })
    }
  }
  throw failure
}

function installOnLinux(file: string, target: string): void {
  mkdirSync(dirname(target), { recursive: true })
  // A copy that stops halfway never looks like an installed app.
  const temp = `${target}.tmp`
  try {
    copyFileSync(file, temp)
    chmodSync(temp, 0o755)
    renameSync(temp, target)
  } finally {
    rmSync(temp, { force: true })
  }
}

/** Installs only for this person, so no system asks for administrator rights. */
export async function installWest(
  file: string,
  platform: NodeJS.Platform,
  places: { macFolders: string[]; appImage: string }
): Promise<void> {
  try {
    if (platform === 'win32') await run(file, ['/S'])
    else if (platform === 'darwin') await installOnMac(file, places.macFolders)
    else installOnLinux(file, places.appImage)
  } catch (error) {
    const full = (error as NodeJS.ErrnoException).code === 'ENOSPC'
    throw new WestInstallError(full ? 'space' : 'install', error)
  }
}
