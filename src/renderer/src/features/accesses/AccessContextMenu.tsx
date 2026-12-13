import { ConfirmDeleteDialog } from '@renderer/components/ConfirmDeleteDialog'
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger
} from '@renderer/components/ui/context-menu'
import { itemAction, openInventoryItem } from '@renderer/features/connections/open-inventory-item'
import { useDeleteAccess, useToggleFavoriteAccess } from '@renderer/hooks/use-accesses'
import { useCanEditGroup } from '@renderer/hooks/use-permissions'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import type { Access } from '@shared/types'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

export function AccessContextMenu({
  access,
  children
}: {
  access: Access
  children: React.ReactNode
}): React.JSX.Element {
  const { t } = useTranslation()
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const toggleFavorite = useToggleFavoriteAccess()
  const deleteAccess = useDeleteAccess()
  const canEdit = useCanEditGroup(access.groupId)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const item = { kind: 'access' as const, access }

  return (
    <>
      <ContextMenu>
        <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
        <ContextMenuContent>
          {itemAction(item) ? (
            <ContextMenuItem
              onSelect={() => void openInventoryItem(item, t('inventory.openError'))}
            >
              {t('inventory.open')}
            </ContextMenuItem>
          ) : null}
          <ContextMenuItem onSelect={() => toggleFavorite.mutate(access.id)}>
            {t(access.isFavorite ? 'inventory.unfavorite' : 'inventory.favorite')}
          </ContextMenuItem>
          {canEdit ? (
            <>
              <ContextMenuItem
                onSelect={() => openDialog({ type: 'access', mode: 'edit', id: access.id })}
              >
                {t('common.edit')}
              </ContextMenuItem>
              <ContextMenuSeparator />
              <ContextMenuItem variant="destructive" onSelect={() => setConfirmOpen(true)}>
                {t('common.delete')}
              </ContextMenuItem>
            </>
          ) : null}
        </ContextMenuContent>
      </ContextMenu>
      <ConfirmDeleteDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={t('inventory.deleteAccess', { name: access.name })}
        description={t('inventory.deleteBody')}
        confirming={deleteAccess.isPending}
        onConfirm={async () => {
          await deleteAccess.mutateAsync(access.id)
          setConfirmOpen(false)
        }}
      />
    </>
  )
}
