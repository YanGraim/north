import { describe, expect, it } from 'vitest'
import { elapsed, relativeTime } from './relative-time'

const now = Date.parse('2026-12-11T12:00:00Z')
const ago = (ms: number): string => new Date(now - ms).toISOString()

describe('relativeTime', () => {
  it('speaks the UI language', () => {
    expect(relativeTime(ago(12 * 60_000), 'pt-BR', now)).toMatch(/12 min/)
    expect(relativeTime(ago(86_400_000), 'pt-BR', now)).toBe('ontem')
    expect(relativeTime(ago(86_400_000), 'en', now)).toBe('yesterday')
  })
  it('falls back to a date and survives bad input', () => {
    expect(relativeTime(ago(60 * 86_400_000), 'pt-BR', now)).toMatch(/^\d{2}\/\d{2}\/\d{2}$/)
    expect(relativeTime('nope', 'pt-BR', now)).toBe('—')
  })
})

describe('elapsed', () => {
  it('stays short', () => {
    expect(elapsed(ago(26 * 60_000), now)).toBe('26 min')
    expect(elapsed(ago(112 * 60_000), now)).toBe('1h52')
    expect(elapsed(ago(3 * 86_400_000), now)).toBe('3 d')
    expect(elapsed('nope', now)).toBe('—')
  })
})
