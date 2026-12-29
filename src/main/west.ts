import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { shell } from 'electron'

export const WEST_DOWNLOAD_URL = 'https://github.com/juancarlo99/west-releases/releases/latest'

/** West only ships for Windows, and its installer always uses this per-user folder. */
export function findWest(
  platform: NodeJS.Platform = process.platform,
  localAppData: string | undefined = process.env.LOCALAPPDATA,
  exists: (path: string) => boolean = existsSync
): string | null {
  if (platform !== 'win32' || !localAppData) return null
  const path = join(localAppData, 'Programs', 'west', 'West.exe')
  return exists(path) ? path : null
}

/** Opens the West IDE (or brings it to the front), or its download page when it is not installed. */
export async function openWest(): Promise<void> {
  const path = findWest()
  // openPath resolves with an error message instead of rejecting
  if (path && !(await shell.openPath(path))) return
  await shell.openExternal(WEST_DOWNLOAD_URL)
}
