import { describe, expect, it } from 'vitest'
import {
  adjacentPane,
  applyLayout,
  focusTab,
  isSplittable,
  paneRect,
  type SplitTab,
  visiblePanes
} from './split-view'

const tabs: SplitTab[] = [
  { id: 'workspace', kind: 'workspace' },
  { id: 'a', kind: 'session' },
  { id: 'b', kind: 'session' },
  { id: 'c', kind: 'workflow-run' },
  { id: 'd', kind: 'session' },
  { id: 'e', kind: 'session' }
]
const base = { tabs, activeTabId: 'b', layout: 'columns' as const, paneIds: ['a', 'b'] }

describe('visiblePanes', () => {
  it('shows nothing while Home is open', () => {
    expect(isSplittable(tabs[0])).toBe(false)
    expect(visiblePanes({ ...base, activeTabId: 'workspace' })).toEqual([])
  })
  it('shows one pane in the single layout', () => {
    expect(visiblePanes({ ...base, layout: 'single' })).toEqual(['b'])
  })
  it('follows the tab bar order, whichever pane has focus', () => {
    expect(visiblePanes({ ...base, paneIds: ['b', 'a'] })).toEqual(['a', 'b'])
    expect(visiblePanes({ ...base, activeTabId: 'a' })).toEqual(['a', 'b'])
  })
  it('drops closed tabs', () => {
    expect(visiblePanes({ ...base, paneIds: ['gone', 'b'] })).toEqual(['b'])
  })
  it('never shows more than the layout holds', () => {
    const all = { ...base, paneIds: ['a', 'b', 'c', 'd', 'e'] }
    expect(visiblePanes(all)).toHaveLength(2)
    expect(visiblePanes({ ...all, layout: 'grid' })).toHaveLength(4)
  })
})

describe('focusTab', () => {
  it('only moves focus to a tab already on screen', () => {
    expect(focusTab(base, 'a')).toEqual({ activeTabId: 'a', paneIds: ['a', 'b'] })
  })
  it('replaces the focused pane when full', () => {
    expect(focusTab(base, 'c')).toEqual({ activeTabId: 'c', paneIds: ['a', 'c'] })
  })
  it('fills a free pane first', () => {
    expect(focusTab({ ...base, paneIds: ['b'] }, 'c').paneIds).toEqual(['b', 'c'])
  })
  it('keeps the panes when going Home, and restores them on the way back', () => {
    const home = { ...base, ...focusTab(base, 'workspace') }
    expect(home).toMatchObject({ activeTabId: 'workspace', paneIds: ['a', 'b'] })
    expect(focusTab(home, 'a').paneIds).toEqual(['a', 'b'])
  })
})

describe('applyLayout', () => {
  it('fills with the nearest sessions', () => {
    const single = { ...base, layout: 'single' as const, paneIds: ['d'], activeTabId: 'd' }
    expect(applyLayout(single, 'columns').paneIds).toEqual(['d', 'c'])
    expect(applyLayout(single, 'grid').paneIds).toHaveLength(4)
  })
  it('keeps the focused session when shrinking', () => {
    expect(applyLayout(base, 'single')).toEqual({ layout: 'single', paneIds: ['b'] })
  })
  it('does nothing on Home', () => {
    expect(applyLayout({ ...base, activeTabId: 'workspace' }, 'grid').layout).toBe('columns')
  })
})

describe('adjacentPane', () => {
  it('wraps around and ignores a lone pane', () => {
    expect(adjacentPane(['a', 'b'], 'b', 1)).toBe('a')
    expect(adjacentPane(['a', 'b'], 'a', -1)).toBe('b')
    expect(adjacentPane(['a'], 'a', 1)).toBeNull()
  })
})

describe('paneRect', () => {
  it('covers the whole area for every layout', () => {
    for (const [layout, count] of [
      ['single', 1],
      ['columns', 2],
      ['rows', 2],
      ['grid', 3],
      ['grid', 4]
    ] as const) {
      const area = Array.from({ length: count }, (_, i) => paneRect(layout, i, count)).reduce(
        (sum, r) => sum + r.w * r.h,
        0
      )
      expect(area, `${layout} ${count}`).toBe(10_000)
    }
  })
})
