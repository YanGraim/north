import { type InventoryListItem, itemId } from '@renderer/features/connections/inventory-items'
import { apiReady, sqlStudioReady, supportsSqlStudio } from '@renderer/lib/access-ui'
import { toastError } from '@renderer/lib/toast'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import {
  openAccessSession,
  openConnectionSession,
  sessionKindForProtocol
} from '@renderer/stores/sessions-store'

/** What the main button does; null when the item only has details (logins, notes). */
export function itemAction(item: InventoryListItem): 'connect' | 'open' | 'web' | null {
  if (item.kind === 'connection') {
    return sessionKindForProtocol(item.connection.protocol) ? 'connect' : null
  }
  if (item.access.type === 'login') return item.access.url ? 'web' : null
  return supportsSqlStudio(item.access) || item.access.type === 'api' ? 'open' : null
}

/** Opens the item as a session tab; an incomplete access opens its form instead. */
export async function openInventoryItem(
  item: InventoryListItem,
  errorMessage: string
): Promise<void> {
  try {
    if (item.kind === 'connection') {
      const { id, name, protocol, username, host } = item.connection
      await openConnectionSession(id, {
        title: name,
        protocol,
        sessionKind: sessionKindForProtocol(protocol),
        username,
        host
      })
      return
    }
    const { access } = item
    if (access.type === 'login' && access.url) {
      // the portal may only answer inside the client's VPN
      await window.north.vpn.prepareAccess(access.id)
      window.open(access.url, '_blank', 'noreferrer')
      return
    }
    const isApi = access.type === 'api'
    if (isApi ? !apiReady(access) : !sqlStudioReady(access)) {
      useInventoryDialogsStore.getState().open({ type: 'access', mode: 'edit', id: itemId(item) })
      return
    }
    await openAccessSession(access.id, {
      title: access.name,
      protocol: isApi ? 'api' : (access.engine ?? undefined),
      sessionKind: isApi ? 'api' : 'database',
      username: access.username,
      host: isApi ? access.url : access.host
    })
  } catch (error) {
    toastError(error, errorMessage)
  }
}
