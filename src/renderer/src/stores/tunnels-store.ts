import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type TunnelDefinition = {
  id: string
  connectionId: string
  name: string
  localPort: number
  remoteHost: string
  remotePort: number
}

type TunnelsState = {
  definitions: TunnelDefinition[]
  add: (def: Omit<TunnelDefinition, 'id'>) => void
  remove: (id: string) => void
}

/** Saved tunnels per server, on this computer (ADR 0023). No secrets in here. */
export const useTunnelsStore = create<TunnelsState>()(
  persist(
    (set) => ({
      definitions: [],
      add: (def) =>
        set((s) => ({ definitions: [...s.definitions, { ...def, id: crypto.randomUUID() }] })),
      remove: (id) => set((s) => ({ definitions: s.definitions.filter((d) => d.id !== id) }))
    }),
    { name: 'north-tunnels' }
  )
)
