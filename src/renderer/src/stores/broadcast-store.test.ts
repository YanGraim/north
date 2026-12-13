import { beforeEach, describe, expect, it } from 'vitest'
import { inputTargets, useBroadcastStore } from './broadcast-store'
import { type SessionTab, useSessionsStore } from './sessions-store'

const tab = (id: string, environmentName = 'Homologação'): SessionTab => ({
  id,
  kind: 'session',
  title: id,
  sessionId: `s-${id}`,
  sessionKind: 'terminal',
  connectionId: id,
  state: 'connected',
  environmentName
})

function show(tabs: SessionTab[], paneIds: string[]): void {
  useSessionsStore.setState({ tabs, activeTabId: paneIds[0], layout: 'columns', paneIds })
}

describe('inputTargets', () => {
  beforeEach(() => useBroadcastStore.setState({ enabled: true }))

  it('repeats typing in the sessions on screen, and only those', () => {
    show([tab('a'), tab('b'), tab('c')], ['a', 'b'])
    expect(inputTargets('s-a', 'l')).toEqual(['s-a', 's-b'])
    expect(inputTargets('s-c', 'l')).toEqual(['s-c'])
  })
  it('stays in one session when off', () => {
    useBroadcastStore.setState({ enabled: false })
    show([tab('a'), tab('b')], ['a', 'b'])
    expect(inputTargets('s-a', 'l')).toEqual(['s-a'])
  })
  it('never reaches production, even if it was already on', () => {
    show([tab('a'), tab('b', 'Produção')], ['a', 'b'])
    expect(inputTargets('s-a', 'rm -rf')).toEqual(['s-a'])
  })
  it('does not repeat automatic replies', () => {
    show([tab('a'), tab('b')], ['a', 'b'])
    expect(inputTargets('s-a', '\u001b[1;1R')).toEqual(['s-a'])
  })
})
