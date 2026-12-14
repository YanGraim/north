import { isProductionEnvironment } from '@renderer/lib/environment-color'

export type BroadcastTab = {
  id: string
  sessionId?: string
  sessionKind?: string
  state?: string
  connectionId?: string | null
  environmentName?: string | null
}

export type BroadcastBlock = 'few' | 'production' | 'unknown'

/**
 * Who receives "type in all". Fails closed: one production session, or a connection
 * whose environment is not known yet, blocks it for everyone.
 */
export function broadcastPlan(panes: BroadcastTab[]): {
  sessionIds: string[]
  blocked: BroadcastBlock | null
} {
  const terminals = panes.filter(
    (tab) => tab.sessionKind === 'terminal' && tab.sessionId && tab.state === 'connected'
  )
  if (terminals.length < 2) return { sessionIds: [], blocked: 'few' }
  if (terminals.some((tab) => isProductionEnvironment(tab.environmentName ?? ''))) {
    return { sessionIds: [], blocked: 'production' }
  }
  if (terminals.some((tab) => tab.connectionId && !tab.environmentName)) {
    return { sessionIds: [], blocked: 'unknown' }
  }
  return { sessionIds: terminals.map((tab) => tab.sessionId as string), blocked: null }
}

const ESC = '\u001b'
// Replies xterm sends on its own (cursor position, device attributes, colors, focus, mouse).
const AUTO_REPLY = new RegExp(`^${ESC}(?:\\[[?>=]?[\\d;]*[cRny]|\\[[IO]|\\[<|\\[M|[\\]P])`)

/** False for data the emulator sends by itself; repeating it elsewhere would print garbage. */
export function isUserInput(data: string): boolean {
  return !AUTO_REPLY.test(data)
}
