import { visiblePanes } from '@renderer/lib/split-view'
import { type BroadcastTab, broadcastPlan, isUserInput } from '@renderer/lib/terminal/broadcast'
import { useSessionsStore } from '@renderer/stores/sessions-store'
import { create } from 'zustand'

type BroadcastState = { enabled: boolean; setEnabled: (enabled: boolean) => void }

/** "Type in all". Never persisted, so it is always off when the app starts. */
export const useBroadcastStore = create<BroadcastState>((set) => ({
  enabled: false,
  setEnabled: (enabled) => set({ enabled })
}))

export function paneTabs(): BroadcastTab[] {
  const state = useSessionsStore.getState()
  const panes = new Set(visiblePanes(state))
  return state.tabs.filter((tab) => panes.has(tab.id))
}

/** Sessions that must receive this input. Rules are checked on every write, not on toggle. */
export function inputTargets(sessionId: string, data: string): string[] {
  if (!useBroadcastStore.getState().enabled || !isUserInput(data)) return [sessionId]
  const { sessionIds } = broadcastPlan(paneTabs())
  return sessionIds.includes(sessionId) ? sessionIds : [sessionId]
}
