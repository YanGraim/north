import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readUpdateChannel, UPDATE_CHANNEL_FILE, writeUpdateChannel } from './update-channel'

describe('update channel', () => {
  it('is stable unless beta was chosen', () => {
    const dir = mkdtempSync(join(tmpdir(), 'north-channel-'))
    expect(readUpdateChannel(dir)).toBe('stable')
    writeUpdateChannel(dir, 'beta')
    expect(readUpdateChannel(dir)).toBe('beta')
    writeFileSync(join(dir, UPDATE_CHANNEL_FILE), '{"channel":"alpha"}')
    expect(readUpdateChannel(dir)).toBe('stable')
  })
})
