import type { SessionTab } from '@renderer/stores/sessions-store'

export type ClientUsage = { clientId: string; sessions: number; colors: string[]; down: number }

type Lookup = {
  /** Client that owns the connection, access or collection of a tab. */
  clientOf: (tab: SessionTab) => string | null
  colorOf: (tab: SessionTab) => string | null
  /** Monitored connections that are down, by client. */
  downByClient: Map<string, number>
}

/** Clients with open sessions, in the order they were opened. */
export function clientsInUse(tabs: SessionTab[], lookup: Lookup): ClientUsage[] {
  const byClient = new Map<string, ClientUsage>()
  for (const tab of tabs) {
    if (tab.kind === 'workspace') continue
    const clientId = lookup.clientOf(tab)
    if (!clientId) continue
    const usage = byClient.get(clientId) ?? {
      clientId,
      sessions: 0,
      colors: [],
      down: lookup.downByClient.get(clientId) ?? 0
    }
    usage.sessions += 1
    const color = lookup.colorOf(tab)
    if (color) usage.colors.push(color)
    byClient.set(clientId, usage)
  }
  return [...byClient.values()]
}
