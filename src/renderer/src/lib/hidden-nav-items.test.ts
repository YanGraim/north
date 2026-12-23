import { describe, expect, it } from 'vitest'
import { sanitizeHiddenNavItems, withNavItemVisible } from './hidden-nav-items'

describe('hidden nav items', () => {
  it('ignores unknown, repeated and malformed stored values', () => {
    expect(sanitizeHiddenNavItems(['agents', 'agents', 'clients', 'settings', 3])).toEqual([
      'agents'
    ])
    expect(sanitizeHiddenNavItems(undefined)).toEqual([])
    expect(sanitizeHiddenNavItems('agents')).toEqual([])
  })

  it('hides and shows an item', () => {
    const hidden = withNavItemVisible([], 'agents', false)
    expect(hidden).toEqual(['agents'])
    expect(withNavItemVisible(hidden, 'agents', false)).toEqual(['agents'])
    expect(withNavItemVisible(hidden, 'agents', true)).toEqual([])
  })
})
