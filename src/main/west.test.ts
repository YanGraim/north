import { join, resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  openPath: vi.fn(),
  openExternal: vi.fn(),
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  readWestRelease: vi.fn(),
  downloadWest: vi.fn(),
  installWest: vi.fn()
}))
vi.mock('electron', () => ({
  app: { getPath: (name: string) => `/${name}` },
  ipcMain: { handle: vi.fn() },
  net: { fetch: vi.fn() },
  shell: { openPath: mocks.openPath, openExternal: mocks.openExternal }
}))
vi.mock('node:fs', () => {
  const fs = {
    existsSync: mocks.existsSync,
    readFileSync: mocks.readFileSync,
    mkdtempSync: () => '/temp/x',
    rmSync: vi.fn()
  }
  return { ...fs, default: fs }
})
vi.mock('./west-install', async () => {
  class WestInstallError extends Error {
    constructor(readonly reason: string) {
      super(reason)
    }
  }
  return {
    WEST_RELEASES: 'https://github.com/juancarlo99/west-releases/releases',
    WestInstallError,
    readWestRelease: mocks.readWestRelease,
    downloadWest: mocks.downloadWest,
    installWest: mocks.installWest
  }
})

import {
  envForAppImage,
  findWest,
  installOfferedWest,
  openWest,
  WEST_DOWNLOAD_URL,
  type WestPlaces
} from './west'
import { WestInstallError } from './west-install'

const base = join('C:', 'Users', 'me', 'AppData', 'Local')
const west = join(base, 'Programs', 'west', 'West.exe')
const release = { version: '1.2.3', name: 'x.exe', size: 10, sha512: '' }
const at = (platform: NodeJS.Platform, more: Partial<WestPlaces> = {}): WestPlaces => ({
  platform,
  home: '/home/me',
  localAppData: base,
  appData: '/home/me/.config',
  ...more
})
const only = (path: string): void => {
  mocks.existsSync.mockImplementation((asked: string) => asked === path)
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.unstubAllEnvs()
  vi.stubEnv('LOCALAPPDATA', base)
  vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  mocks.readFileSync.mockImplementation(() => {
    throw new Error('ENOENT')
  })
})

describe('findWest', () => {
  it('looks in the folder of the Windows installer', () => {
    only(west)
    expect(findWest(at('win32'))).toBe(west)
    expect(findWest(at('win32', { localAppData: undefined }))).toBeNull()
    expect(findWest(at('darwin'))).toBeNull()
  })

  it('looks in both application folders of macOS', () => {
    for (const path of [
      join('/Applications', 'West.app'),
      join('/home/me', 'Applications', 'West.app')
    ]) {
      only(path)
      expect(findWest(at('darwin'))).toBe(path)
    }
  })

  it('on Linux, finds what North installed or where West says it is', () => {
    const installed = join('/home/me', '.local', 'share', 'west', 'West.AppImage')
    only(installed)
    expect(findWest(at('linux'))).toBe(installed)

    const recorded = resolve('/opt/West-1.2.3.AppImage')
    mocks.readFileSync.mockReturnValue(`${recorded}\n`)
    mocks.existsSync.mockReturnValue(true)
    expect(findWest(at('linux'))).toBe(recorded)
    // Deleted after being recorded.
    only(installed)
    expect(findWest(at('linux'))).toBe(installed)
    mocks.existsSync.mockReturnValue(true)
    for (const strange of ['West.AppImage', resolve('/bin/sh'), '']) {
      mocks.readFileSync.mockReturnValue(strange)
      expect(findWest(at('linux'))).toBe(installed)
    }
  })
})

describe('envForAppImage', () => {
  it('takes out what the AppImage of North set for itself', () => {
    const env = {
      APPIMAGE: '/x/North.AppImage',
      APPDIR: '/tmp/.mount_N',
      PATH: '/tmp/.mount_N/usr/sbin:/usr/bin',
      LD_LIBRARY_PATH: '/tmp/.mount_N/usr/lib',
      HOME: '/home/me'
    }
    expect(envForAppImage(env)).toEqual({ PATH: '/usr/bin', HOME: '/home/me' })
    expect(envForAppImage({ PATH: '/usr/bin' })).toEqual({ PATH: '/usr/bin' })
  })
})

describe('openWest', () => {
  it('opens the installed app', async () => {
    only(west)
    mocks.openPath.mockResolvedValue('')
    expect(await openWest()).toBeNull()
    expect(mocks.openPath).toHaveBeenCalledWith(west)
    expect(mocks.readWestRelease).not.toHaveBeenCalled()
  })

  it('offers the version for this computer when it is missing', async () => {
    mocks.readWestRelease.mockResolvedValue(release)
    expect(await openWest()).toEqual({ version: '1.2.3', size: 10 })
    expect(mocks.openExternal).not.toHaveBeenCalled()
  })

  it('leads to the download page without a version, without internet, or if it does not open', async () => {
    mocks.readWestRelease.mockResolvedValueOnce(null)
    expect(await openWest()).toBeNull()
    mocks.readWestRelease.mockRejectedValueOnce(new Error('offline'))
    expect(await openWest()).toBeNull()
    only(west)
    mocks.openPath.mockResolvedValue('Failed to open path')
    expect(await openWest()).toBeNull()
    expect(mocks.openExternal.mock.calls).toEqual(Array(3).fill([WEST_DOWNLOAD_URL]))
  })
})

describe('installOfferedWest', () => {
  const offer = async (): Promise<void> => {
    mocks.readWestRelease.mockResolvedValue(release)
    await openWest()
  }

  it('installs what was offered and opens it', async () => {
    await offer()
    mocks.installWest.mockImplementation(async () => only(west))
    mocks.openPath.mockResolvedValue('')
    expect(await installOfferedWest(vi.fn())).toEqual({ ok: true })
    expect(mocks.openPath).toHaveBeenCalledWith(west)
    // The offer is used once.
    expect(await installOfferedWest(vi.fn())).toEqual({ ok: false, reason: 'install' })
    expect(mocks.downloadWest).toHaveBeenCalledTimes(1)
  })

  it('never installs a file that was not approved', async () => {
    await offer()
    mocks.downloadWest.mockRejectedValue(new WestInstallError('changed'))
    expect(await installOfferedWest(vi.fn())).toEqual({ ok: false, reason: 'changed' })
    expect(mocks.installWest).not.toHaveBeenCalled()
  })

  it('tells when it does not open', async () => {
    await offer()
    mocks.installWest.mockImplementation(async () => only(west))
    mocks.openPath.mockResolvedValue('error')
    expect(await installOfferedWest(vi.fn())).toEqual({ ok: false, reason: 'open' })
  })
})
