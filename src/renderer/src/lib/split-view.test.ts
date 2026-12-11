import { describe, expect, it } from 'vitest'
import { normalizeSplit, pickSplitPartner, type SplitTab, splitSide } from './split-view'

const tabs: SplitTab[] = [
  { id: 'home', kind: 'workspace' },
  { id: 'a', kind: 'session' },
  { id: 'b', kind: 'session' },
  { id: 'w', kind: 'workflow-run' }
]

describe('pickSplitPartner', () => {
  it('prefers the nearest tab to the left', () => {
    expect(pickSplitPartner(tabs, 'b')).toBe('a')
  })
  it('falls back to the right when nothing is on the left', () => {
    expect(pickSplitPartner(tabs, 'a')).toBe('b')
  })
  it('never pairs with the Panel tab', () => {
    expect(pickSplitPartner(tabs.slice(0, 2), 'a')).toBeNull()
  })
  it('returns null when the active tab is the Panel', () => {
    expect(pickSplitPartner(tabs, 'home')).toBeNull()
  })
})

describe('normalizeSplit', () => {
  it('keeps a valid pair', () => {
    expect(normalizeSplit(tabs, 'a', 'b')).toBe('b')
  })
  it('drops the split when the partner was closed', () => {
    expect(normalizeSplit(tabs, 'a', 'gone')).toBeNull()
  })
  it('drops the split when the Panel becomes active', () => {
    expect(normalizeSplit(tabs, 'home', 'b')).toBeNull()
  })
  it('drops the split when both sides are the same tab', () => {
    expect(normalizeSplit(tabs, 'b', 'b')).toBeNull()
  })
})

describe('splitSide', () => {
  it('follows the tab bar order, whichever side has focus', () => {
    expect(splitSide(tabs, 'a', 'b')).toBe('left')
    expect(splitSide(tabs, 'b', 'a')).toBe('right')
  })
})
