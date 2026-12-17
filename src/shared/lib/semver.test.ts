import { describe, expect, it } from 'vitest'
import { compareVersions, isNewerVersion, isPrerelease } from './semver'

describe('isNewerVersion', () => {
  it('returns true only when remote is greater', () => {
    expect(isNewerVersion('0.1.3', '0.1.2')).toBe(true)
    expect(isNewerVersion('0.2.0', '0.1.9')).toBe(true)
    expect(isNewerVersion('1.0.0', '0.9.9')).toBe(true)
  })

  it('returns false for equal or older remote versions', () => {
    expect(isNewerVersion('0.1.2', '0.1.3')).toBe(false)
    expect(isNewerVersion('0.1.3', '0.1.3')).toBe(false)
    expect(isNewerVersion('0.1.0', '0.1.3')).toBe(false)
  })

  it('tolerates a leading v', () => {
    expect(isNewerVersion('v0.1.4', '0.1.3')).toBe(true)
    expect(isNewerVersion('0.1.3', 'v0.1.3')).toBe(false)
  })
})

describe('prerelease versions', () => {
  it('orders betas before their release and after the previous one', () => {
    const sorted = ['0.1.66', '0.1.66-beta.10', '0.1.65', '0.1.66-beta.2', 'v0.1.66-beta.1'].sort(
      compareVersions
    )
    expect(sorted).toEqual([
      '0.1.65',
      'v0.1.66-beta.1',
      '0.1.66-beta.2',
      '0.1.66-beta.10',
      '0.1.66'
    ])
    expect(isNewerVersion('0.1.66-beta.1', '0.1.65')).toBe(true)
    expect(isNewerVersion('0.1.66', '0.1.66-beta.3')).toBe(true)
    expect(isNewerVersion('0.1.66-beta.3', '0.1.66')).toBe(false)
    expect(isPrerelease('0.1.66-beta.1')).toBe(true)
    expect(isPrerelease('0.1.66')).toBe(false)
  })
})
