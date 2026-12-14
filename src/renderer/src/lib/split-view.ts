/** Minimal tab shape the layout rules need. */
export type SplitTab = { id: string; kind: 'workspace' | 'session' | 'workflow-run' }

/** How open sessions share the screen. */
export type SessionLayout = 'single' | 'columns' | 'rows' | 'grid'

export const LAYOUT_CAPACITY: Record<SessionLayout, number> = {
  single: 1,
  columns: 2,
  rows: 2,
  grid: 4
}

type PaneState = {
  tabs: SplitTab[]
  activeTabId: string
  layout: SessionLayout
  /** Tabs sharing the screen. May briefly name closed tabs; `visiblePanes` filters them. */
  paneIds: string[]
}

/** Only real sessions and workflow runs can share the screen; the Home tab never does. */
export function isSplittable(tab: SplitTab | undefined): boolean {
  return Boolean(tab && tab.kind !== 'workspace')
}

/** Panes on screen in tab-bar order, so moving focus never moves a session around. */
export function visiblePanes({ tabs, activeTabId, layout, paneIds }: PaneState): string[] {
  if (!isSplittable(tabs.find((tab) => tab.id === activeTabId))) return []
  if (layout === 'single') return [activeTabId]
  const others = paneIds
    .filter((id) => id !== activeTabId && isSplittable(tabs.find((tab) => tab.id === id)))
    .slice(0, LAYOUT_CAPACITY[layout] - 1)
  const shown = new Set([activeTabId, ...others])
  return tabs.filter((tab) => shown.has(tab.id)).map((tab) => tab.id)
}

/**
 * Focus a tab. One already on screen only takes focus; any other fills a free pane,
 * or takes the place of the focused one when the layout is full.
 */
export function focusTab(state: PaneState, id: string): Pick<PaneState, 'activeTabId' | 'paneIds'> {
  if (!isSplittable(state.tabs.find((tab) => tab.id === id))) {
    return { activeTabId: id, paneIds: state.paneIds }
  }
  const valid = state.paneIds.filter((paneId) =>
    isSplittable(state.tabs.find((tab) => tab.id === paneId))
  )
  if (valid.includes(id)) return { activeTabId: id, paneIds: valid }
  if (valid.length < LAYOUT_CAPACITY[state.layout]) {
    return { activeTabId: id, paneIds: [...valid, id] }
  }
  const replaced = valid.includes(state.activeTabId) ? state.activeTabId : valid[valid.length - 1]
  return { activeTabId: id, paneIds: valid.map((paneId) => (paneId === replaced ? id : paneId)) }
}

/** Switch layout, filling free panes with the sessions nearest to the focused one. */
export function applyLayout(
  state: PaneState,
  layout: SessionLayout
): Pick<PaneState, 'layout' | 'paneIds'> {
  const index = state.tabs.findIndex((tab) => tab.id === state.activeTabId)
  if (!isSplittable(state.tabs[index])) return { layout: state.layout, paneIds: state.paneIds }
  const nearest = state.tabs
    .map((tab, i) => ({ tab, distance: Math.abs(i - index) }))
    .filter(({ tab }) => isSplittable(tab))
    .sort((a, b) => a.distance - b.distance)
    .map(({ tab }) => tab.id)
  const ordered = [...new Set([state.activeTabId, ...visiblePanes(state), ...nearest])]
  return { layout, paneIds: ordered.slice(0, LAYOUT_CAPACITY[layout]) }
}

/** Next or previous pane, wrapping around; null when there is only one. */
export function adjacentPane(panes: string[], activeId: string, step: 1 | -1): string | null {
  const index = panes.indexOf(activeId)
  if (index < 0 || panes.length < 2) return null
  return panes[(index + step + panes.length) % panes.length]
}

/** Pane position in percent of the session area. */
export type PaneRect = { x: number; y: number; w: number; h: number }

export function paneRect(layout: SessionLayout, index: number, count: number): PaneRect {
  if (layout === 'single' || count < 2) return { x: 0, y: 0, w: 100, h: 100 }
  if (layout === 'rows') return { x: 0, y: index * 50, w: 100, h: 50 }
  if (layout === 'columns' || count === 2) return { x: index * 50, y: 0, w: 50, h: 100 }
  // Grid: the third of three spans the whole bottom row.
  if (index === 2 && count === 3) return { x: 0, y: 50, w: 100, h: 50 }
  return { x: (index % 2) * 50, y: Math.floor(index / 2) * 50, w: 50, h: 50 }
}
