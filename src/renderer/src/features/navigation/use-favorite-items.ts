import {
  type InventoryListItem,
  sortInventory
} from '@renderer/features/connections/inventory-items'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { useConnections } from '@renderer/hooks/use-connections'
import { useMemo } from 'react'

/** Favorites shown as shortcuts. Nine at most, one per number key, in a stable order. */
export function useFavoriteItems(): InventoryListItem[] {
  const { data: connections } = useConnections({ isFavorite: true })
  const { data: accesses } = useAccesses({ isFavorite: true })
  return useMemo(
    () =>
      sortInventory(
        [
          ...(connections ?? []).map((connection) => ({ kind: 'connection' as const, connection })),
          ...(accesses ?? []).map((access) => ({ kind: 'access' as const, access }))
        ],
        'name'
      ).slice(0, 9),
    [connections, accesses]
  )
}
