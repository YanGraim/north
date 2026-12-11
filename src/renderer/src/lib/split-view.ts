/** Minimal tab shape the split-view rules need. */
export type SplitTab = { id: string; kind: 'workspace' | 'session' | 'workflow-run' }

/** Only real sessions and workflow runs can sit side by side; the Panel tab never does. */
export function isSplittable(tab: SplitTab | undefined): boolean {
  return Boolean(tab && tab.kind !== 'workspace')
}

/**
 * Partner shown next to the active tab when the user splits without choosing one:
 * the nearest splittable tab to the left of the active one, else the nearest to the right.
 */
export function pickSplitPartner(tabs: SplitTab[], activeId: string): string | null {
  const index = tabs.findIndex((tab) => tab.id === activeId)
  if (index < 0 || !isSplittable(tabs[index])) return null
  for (let i = index - 1; i >= 0; i -= 1) {
    if (isSplittable(tabs[i])) return tabs[i].id
  }
  for (let i = index + 1; i < tabs.length; i += 1) {
    if (isSplittable(tabs[i])) return tabs[i].id
  }
  return null
}

/** Keeps the split only while both sides still exist, differ and are sessions. */
export function normalizeSplit(
  tabs: SplitTab[],
  activeId: string,
  splitId: string | null
): string | null {
  if (!splitId || splitId === activeId) return null
  const active = tabs.find((tab) => tab.id === activeId)
  const split = tabs.find((tab) => tab.id === splitId)
  return isSplittable(active) && isSplittable(split) ? splitId : null
}

/** Panes follow the tab bar order, so moving focus never moves a session across the screen. */
export function splitSide(tabs: SplitTab[], tabId: string, otherId: string): 'left' | 'right' {
  const index = (id: string): number => tabs.findIndex((tab) => tab.id === id)
  return index(tabId) < index(otherId) ? 'left' : 'right'
}
