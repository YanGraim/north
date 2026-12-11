import { describe, expect, it } from 'vitest'
import { engineGuide, formatBytes } from './container-format'

describe('formatBytes', () => {
  it('formats binary units', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(268435456)).toBe('256 MiB')
    expect(formatBytes(1610612736)).toBe('1.5 GiB')
  })
})

describe('engineGuide', () => {
  it('gives an install command per OS when no engine exists', () => {
    expect(engineGuide('ENGINE_NOT_FOUND', 'darwin')?.command).toContain('colima')
    expect(engineGuide('ENGINE_NOT_FOUND', 'linux')?.command).toContain('docker')
    expect(engineGuide('WSL_NOT_INSTALLED', 'win32')?.command).toContain('wsl --install')
  })

  it('has no guide for transient errors', () => {
    expect(engineGuide('TIMEOUT', 'linux')).toBeNull()
    expect(engineGuide('MALFORMED_OUTPUT', 'darwin')).toBeNull()
  })
})
