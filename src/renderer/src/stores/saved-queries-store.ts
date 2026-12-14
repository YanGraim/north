import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type SavedQuery = { id: string; name: string; sql: string }

type SavedQueriesState = {
  /** Keyed by database (host + name), so each database keeps its own list. */
  byDatabase: Record<string, SavedQuery[]>
  save: (db: string, name: string, sql: string) => void
  remove: (db: string, id: string) => void
}

export const useSavedQueriesStore = create<SavedQueriesState>()(
  persist(
    (set) => ({
      byDatabase: {},
      save: (db, name, sql) =>
        set((s) => ({
          byDatabase: {
            ...s.byDatabase,
            [db]: [
              ...(s.byDatabase[db] ?? []).filter((q) => q.name !== name.trim()),
              { id: crypto.randomUUID(), name: name.trim(), sql }
            ]
          }
        })),
      remove: (db, id) =>
        set((s) => ({
          byDatabase: { ...s.byDatabase, [db]: (s.byDatabase[db] ?? []).filter((q) => q.id !== id) }
        }))
    }),
    { name: 'north-saved-queries' }
  )
)
