import { InventoryIcon } from '@renderer/components/InventoryIcon'
import { cn } from '@renderer/lib/utils'
import { type InventoryGroupId, type InventoryListItem, itemGroup } from './inventory-items'

/** One tint per kind, so servers, databases, APIs and accesses read apart at a glance. */
export const ITEM_GROUP_TINT: Record<InventoryGroupId, string> = {
  servers: 'bg-sky-500/15 text-sky-400',
  databases: 'bg-amber-500/15 text-amber-400',
  apis: 'bg-violet-500/15 text-violet-400',
  others: 'bg-emerald-500/15 text-emerald-400'
}

export function ItemTypeIcon({
  item,
  size = 'md'
}: {
  item: InventoryListItem
  size?: 'sm' | 'md'
}): React.JSX.Element {
  return (
    <span
      aria-hidden
      data-kind={itemGroup(item)}
      className={cn(
        'flex shrink-0 items-center justify-center rounded-lg',
        size === 'md' ? 'size-9' : 'size-6 rounded-md',
        ITEM_GROUP_TINT[itemGroup(item)]
      )}
    >
      <InventoryIcon
        className={size === 'md' ? 'size-[18px]' : 'size-3.5'}
        protocol={item.kind === 'connection' ? item.connection.protocol : null}
        accessType={item.kind === 'access' ? item.access.type : null}
        engine={item.kind === 'access' ? item.access.engine : null}
      />
    </span>
  )
}
