import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { UpdateChannel } from '@shared/types'

/** Which releases this computer receives: published ones, or betas too. */
export const UPDATE_CHANNEL_FILE = 'update-channel.json'

export function readUpdateChannel(userData: string): UpdateChannel {
  try {
    const raw = JSON.parse(readFileSync(join(userData, UPDATE_CHANNEL_FILE), 'utf8')) as unknown
    return raw !== null &&
      typeof raw === 'object' &&
      (raw as { channel?: unknown }).channel === 'beta'
      ? 'beta'
      : 'stable'
  } catch {
    return 'stable'
  }
}

export function writeUpdateChannel(userData: string, channel: UpdateChannel): void {
  const path = join(userData, UPDATE_CHANNEL_FILE)
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, `${JSON.stringify({ channel })}\n`)
}
