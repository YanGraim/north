import { describe, expect, it } from 'vitest'
import { LineSplitter, MAX_LINE_BYTES, TRUNCATED_MARKER } from './log-stream'

const enc = (s: string): Uint8Array => new TextEncoder().encode(s)

describe('LineSplitter', () => {
  it('splits complete lines and keeps the partial tail', () => {
    const s = new LineSplitter()
    expect(s.push(enc('a\nb\r\nc'))).toEqual(['a', 'b'])
    expect(s.push(enc('d\n'))).toEqual(['cd'])
    expect(s.flush()).toEqual([])
  })

  it('flushes the last unterminated line at the end', () => {
    const s = new LineSplitter()
    s.push(enc('tail'))
    expect(s.flush()).toEqual(['tail'])
  })

  it('joins a multi-byte character split across chunks', () => {
    const bytes = enc('ação\n')
    const s = new LineSplitter()
    expect(s.push(bytes.slice(0, 2))).toEqual([])
    expect(s.push(bytes.slice(2))).toEqual(['ação'])
  })

  it('replaces invalid UTF-8 with U+FFFD', () => {
    const s = new LineSplitter()
    expect(s.push(new Uint8Array([0x61, 0xff, 0x62, 0x0a]))).toEqual(['a�b'])
  })

  it('caps very large lines with a marker and drops the rest until newline', () => {
    const s = new LineSplitter()
    const huge = 'x'.repeat(MAX_LINE_BYTES * 3)
    const out = [...s.push(enc(huge)), ...s.push(enc(`${huge}\nnext\n`))]
    expect(out).toHaveLength(2)
    expect(out[0]?.endsWith(TRUNCATED_MARKER)).toBe(true)
    expect(out[0]?.length).toBe(MAX_LINE_BYTES + TRUNCATED_MARKER.length)
    expect(out[1]).toBe('next')
  })
})
