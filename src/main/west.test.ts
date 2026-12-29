import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { openPath, openExternal, existsSync } = vi.hoisted(() => ({
  openPath: vi.fn(),
  openExternal: vi.fn(),
  existsSync: vi.fn()
}))
vi.mock('electron', () => ({ shell: { openPath, openExternal } }))
vi.mock('node:fs', () => ({ existsSync, default: { existsSync } }))

import { findWest, openWest, WEST_DOWNLOAD_URL } from './west'

const base = join('C:', 'Users', 'me', 'AppData', 'Local')
const west = join(base, 'Programs', 'west', 'West.exe')

describe('west', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    vi.unstubAllEnvs()
    vi.stubEnv('LOCALAPPDATA', base)
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32')
  })

  it('looks only in the folder of the Windows installer', () => {
    expect(findWest('win32', base, (path) => path === west)).toBe(west)
    expect(findWest('win32', base, () => false)).toBeNull()
    expect(findWest('win32', '', () => true)).toBeNull()
    expect(findWest('darwin', base, () => true)).toBeNull()
  })

  it('opens the installed app', async () => {
    existsSync.mockReturnValue(true)
    openPath.mockResolvedValue('')
    await openWest()
    expect(openPath).toHaveBeenCalledWith(west)
    expect(openExternal).not.toHaveBeenCalled()
  })

  it('leads to the download when it is missing or does not open', async () => {
    existsSync.mockReturnValue(false)
    await openWest()
    expect(openPath).not.toHaveBeenCalled()
    existsSync.mockReturnValue(true)
    openPath.mockResolvedValue('Failed to open path')
    await openWest()
    expect(openExternal.mock.calls).toEqual([[WEST_DOWNLOAD_URL], [WEST_DOWNLOAD_URL]])
  })
})
