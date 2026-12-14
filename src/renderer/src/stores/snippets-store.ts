import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Snippet = { id: string; name: string; command: string }

type SnippetsState = {
  snippets: Snippet[]
  add: (name: string, command: string) => void
  update: (id: string, name: string, command: string) => void
  remove: (id: string) => void
}

/** Saved commands, on this computer. Never store secrets here: they stay in plain text. */
export const useSnippetsStore = create<SnippetsState>()(
  persist(
    (set) => ({
      snippets: [],
      add: (name, command) =>
        set((s) => ({
          snippets: [...s.snippets, { id: crypto.randomUUID(), name: name.trim(), command }]
        })),
      update: (id, name, command) =>
        set((s) => ({
          snippets: s.snippets.map((x) => (x.id === id ? { ...x, name: name.trim(), command } : x))
        })),
      remove: (id) => set((s) => ({ snippets: s.snippets.filter((x) => x.id !== id) }))
    }),
    { name: 'north-snippets' }
  )
)
