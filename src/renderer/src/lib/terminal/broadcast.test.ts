import { describe, expect, it } from 'vitest'
import { type BroadcastTab, broadcastPlan, isUserInput } from './broadcast'

const term = (id: string, extra: Partial<BroadcastTab> = {}): BroadcastTab => ({
  id,
  sessionId: `s-${id}`,
  sessionKind: 'terminal',
  state: 'connected',
  connectionId: `c-${id}`,
  environmentName: 'Homologação',
  ...extra
})

describe('broadcastPlan', () => {
  it('reaches every connected terminal on screen', () => {
    expect(broadcastPlan([term('a'), term('b')])).toEqual({
      sessionIds: ['s-a', 's-b'],
      blocked: null
    })
  })
  it('is blocked by a single production session', () => {
    const plan = broadcastPlan([term('a'), term('b', { environmentName: 'Produção' })])
    expect(plan).toEqual({ sessionIds: [], blocked: 'production' })
  })
  it('is blocked while the environment of a connection is unknown', () => {
    expect(broadcastPlan([term('a'), term('b', { environmentName: null })]).blocked).toBe('unknown')
  })
  it('accepts local terminals, which have no environment', () => {
    const local = { connectionId: null, environmentName: null }
    expect(broadcastPlan([term('a', local), term('b', local)]).blocked).toBeNull()
  })
  it('needs two live terminals', () => {
    expect(broadcastPlan([term('a'), term('b', { state: 'connecting' })]).blocked).toBe('few')
    expect(broadcastPlan([term('a'), term('b', { sessionKind: 'database' })]).blocked).toBe('few')
  })
})

describe('isUserInput', () => {
  it('accepts typing, arrows and pastes', () => {
    for (const data of ['l', '\r', '\u0003', '\u001b[A', '\u001b[200~ls\u001b[201~', '\u001b']) {
      expect(isUserInput(data), JSON.stringify(data)).toBe(true)
    }
  })
  it('rejects replies the terminal sends by itself', () => {
    for (const data of [
      '\u001b[12;40R',
      '\u001b[?1;2c',
      '\u001b[>0;276;0c',
      '\u001b[0n',
      '\u001b[I',
      '\u001b[<0;10;10M',
      '\u001b]11;rgb:0a0a/0e0e/1717\u001b\\'
    ]) {
      expect(isUserInput(data), JSON.stringify(data)).toBe(false)
    }
  })
})
