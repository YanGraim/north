import type { SessionTab } from '@renderer/stores/sessions-store'
import { describe, expect, it } from 'vitest'
import { clientsInUse } from './client-usage'

const tab = (id: string, clientId: string | null): SessionTab => ({
  id,
  kind: 'session',
  title: id,
  clientId
})

describe('clientsInUse', () => {
  it('counts sessions per client and leaves out Home and local terminals', () => {
    const home: SessionTab = { id: 'workspace', kind: 'workspace', title: 'Home' }
    const usage = clientsInUse([home, tab('1', 'acme'), tab('2', null), tab('3', 'acme')], {
      clientOf: (t) => t.clientId ?? null,
      colorOf: (t) => (t.id === '1' ? 'red' : null),
      downByClient: new Map([['acme', 1]])
    })
    expect(usage).toEqual([{ clientId: 'acme', sessions: 2, colors: ['red'], down: 1 }])
  })
})
