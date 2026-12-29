import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { IpcChannels, type WestInstallResult, type WestOffer } from '@shared/ipc'
import { app, ipcMain, net, shell } from 'electron'
import {
  downloadWest,
  installWest,
  readWestRelease,
  WEST_RELEASES,
  WestInstallError,
  type WestRelease
} from './west-install'

export const WEST_DOWNLOAD_URL = `${WEST_RELEASES}/latest`
/** An AppImage that cannot run ends right away. */
const LAUNCH_CHECK_MS = 3_000

export type WestPlaces = {
  platform: NodeJS.Platform
  home: string
  localAppData: string | undefined
  /** Where the apps keep their settings: ~/.config on Linux. */
  appData: string
}

const currentPlaces = (): WestPlaces => ({
  platform: process.platform,
  home: homedir(),
  localAppData: process.env.LOCALAPPDATA,
  appData: app.getPath('appData')
})

const macFolders = (home: string): string[] => ['/Applications', join(home, 'Applications')]
/** Without the version in the name, West replaces this same file when it updates itself. */
const appImageIn = (home: string): string => join(home, '.local', 'share', 'west', 'West.AppImage')

/** An AppImage can be anywhere, so West writes its own address when it opens. */
function recordedAppImage(appData: string): string[] {
  try {
    const path = readFileSync(join(appData, 'West', 'app-path'), 'utf8').trim()
    return isAbsolute(path) && /\.AppImage$/i.test(path) ? [path] : []
  } catch {
    return []
  }
}

/** The installed West, or null. */
export function findWest(places: WestPlaces = currentPlaces()): string | null {
  const { platform, home, localAppData, appData } = places
  let candidates: string[] = []
  if (platform === 'win32') {
    // The installer always uses this per-user folder.
    if (localAppData) candidates = [join(localAppData, 'Programs', 'west', 'West.exe')]
  } else if (platform === 'darwin') {
    candidates = macFolders(home).map((folder) => join(folder, 'West.app'))
  } else if (platform === 'linux') {
    candidates = [...recordedAppImage(appData), appImageIn(home)]
  }
  return candidates.find((path) => existsSync(path)) ?? null
}

/** North may be an AppImage too, and what it sets for itself must not reach West. */
export function envForAppImage(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const { APPIMAGE: _file, APPDIR: mount, ARGV0: _name, OWD: _folder, ...clean } = env
  if (!mount) return clean
  for (const name of ['PATH', 'LD_LIBRARY_PATH', 'XDG_DATA_DIRS', 'GSETTINGS_SCHEMA_DIR']) {
    const kept = clean[name]?.split(':').filter((folder) => folder && !folder.startsWith(mount))
    if (kept?.length) clean[name] = kept.join(':')
    else delete clean[name]
  }
  return clean
}

function launchAppImage(path: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(path, [], { detached: true, stdio: 'ignore', env: envForAppImage() })
    const timer = setTimeout(() => resolve(true), LAUNCH_CHECK_MS)
    child.once('error', () => {
      clearTimeout(timer)
      resolve(false)
    })
    // It ends with 0 when West was already open and only came to the front.
    child.once('exit', (code) => {
      clearTimeout(timer)
      resolve(code === 0)
    })
    child.unref()
  })
}

async function launch(path: string): Promise<boolean> {
  if (process.platform === 'linux') return launchAppImage(path)
  // openPath resolves with an error message instead of rejecting
  return !(await shell.openPath(path))
}

const fetchWest = (url: string, init: { signal: AbortSignal }): Promise<Response> =>
  net.fetch(url, { ...init, cache: 'no-store', credentials: 'omit' })

let offered: WestRelease | null = null
let installing: AbortController | null = null

/**
 * Opens the West IDE (or brings it to the front). When it is not installed, returns the version
 * that can be installed from here, or opens the download page if there is none.
 */
export async function openWest(): Promise<WestOffer | null> {
  const path = findWest()
  if (path && (await launch(path))) return null
  // It is there and did not open: installing over it could hide the reason.
  offered = path
    ? null
    : await readWestRelease(fetchWest, process.platform, process.arch).catch(() => null)
  if (offered) return { version: offered.version, size: offered.size }
  await shell.openExternal(WEST_DOWNLOAD_URL)
  return null
}

/** Installs what was offered on the screen, and opens it (ADR 0027). */
export async function installOfferedWest(
  onProgress: (percent: number) => void
): Promise<WestInstallResult> {
  if (!offered || installing) return { ok: false, reason: 'install' }
  const release = offered
  const control = new AbortController()
  installing = control
  let folder: string | null = null
  try {
    folder = mkdtempSync(join(app.getPath('temp'), 'north-west-'))
    const file = await downloadWest(fetchWest, release, folder, control.signal, onProgress)
    const home = homedir()
    await installWest(file, process.platform, {
      macFolders: macFolders(home),
      appImage: appImageIn(home)
    })
    const path = findWest()
    if (!path) throw new WestInstallError('install')
    if (!(await launch(path))) throw new WestInstallError('open')
    offered = null
    return { ok: true }
  } catch (error) {
    const reason = error instanceof WestInstallError ? error.reason : 'install'
    if (reason !== 'cancelled') console.error('[west]', error)
    return { ok: false, reason }
  } finally {
    installing = null
    if (folder) rmSync(folder, { recursive: true, force: true, maxRetries: 3 })
  }
}

export function registerWestHandlers(): void {
  ipcMain.handle(IpcChannels.APP_OPEN_WEST, () => openWest())
  ipcMain.handle(IpcChannels.APP_INSTALL_WEST, (event) =>
    installOfferedWest((percent) => {
      if (!event.sender.isDestroyed()) {
        event.sender.send(IpcChannels.APP_WEST_PROGRESS, percent)
      }
    })
  )
  ipcMain.handle(IpcChannels.APP_CANCEL_WEST, () => installing?.abort())
}
