import { EmptyState } from '@renderer/components/EmptyState'
import { WorkspaceLink } from '@renderer/components/WorkspaceLink'
import { AddMenu, FilterInput, SortSelect } from '@renderer/features/connections/InventoryControls'
import { InventoryTable } from '@renderer/features/connections/InventoryTable'
import {
  filterInventory,
  type InventoryListItem,
  recentItems,
  sortInventory
} from '@renderer/features/connections/inventory-items'
import { TagContextMenu } from '@renderer/features/navigation/TagContextMenu'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { useClients } from '@renderer/hooks/use-clients'
import { useConnections } from '@renderer/hooks/use-connections'
import { useConnectionHistory } from '@renderer/hooks/use-history'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { useTags } from '@renderer/hooks/use-tags'
import { useWorkspaceNavigate } from '@renderer/hooks/use-workspaces'
import { cn } from '@renderer/lib/utils'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { useUiStore } from '@renderer/stores/ui-store'
import type { AccessType } from '@shared/types'
import { Server } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'

type ListMode = 'all' | 'favorites' | 'recents' | 'tag'

/** Inventory across clients: everything, favorites, recent or one tag. */
export function ConnectionListPage({ mode }: { mode: ListMode }): React.JSX.Element {
  const { t } = useTranslation()
  const { tagId } = useParams()
  const navigate = useWorkspaceNavigate()
  const filter =
    mode === 'favorites' ? { isFavorite: true } : mode === 'tag' && tagId ? { tagId } : undefined
  const { data: connections = [], isLoading } = useConnections(filter)
  const { data: accesses = [] } = useAccesses(filter)
  const { data: history = [] } = useConnectionHistory({ limit: 500 })
  const { data: clients = [] } = useClients()
  const { data: tags = [] } = useTags()
  const sort = useUiStore((s) => s.listSort)
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const can = usePermissions()
  const [query, setQuery] = useState('')

  const items = useMemo((): InventoryListItem[] => {
    const lastAccess = new Map<string, string>()
    for (const entry of history) {
      if (entry.accessId && !lastAccess.has(entry.accessId)) {
        lastAccess.set(entry.accessId, entry.connectedAt)
      }
    }
    return [
      ...connections.map((connection) => ({ kind: 'connection' as const, connection })),
      ...accesses.map((access) => ({
        kind: 'access' as const,
        access,
        lastUsedAt: lastAccess.get(access.id) ?? null
      }))
    ]
  }, [connections, accesses, history])

  const scoped = mode === 'recents' ? recentItems(items, 50) : items
  const shown =
    mode === 'recents'
      ? filterInventory(scoped, query)
      : sortInventory(filterInventory(scoped, query), sort)
  const tag = tags.find((entry) => entry.id === tagId)
  const title =
    mode === 'favorites'
      ? t('nav.favorites')
      : mode === 'recents'
        ? t('nav.recents')
        : mode === 'tag'
          ? (tag?.name ?? t('nav.tags'))
          : t('nav.connections')
  const create = (type: 'connection' | AccessType): void =>
    type === 'connection'
      ? openDialog({ type: 'connection', mode: 'create' })
      : openDialog({ type: 'access', mode: 'create', accessType: type })
  const emptyInventory = mode === 'all' && !isLoading && clients.length === 0 && items.length === 0

  return (
    <div className="h-full min-h-0 overflow-y-auto" data-testid="inventory-page">
      <div className="flex min-w-0 flex-col gap-4 px-8 py-5">
        <header className="flex flex-wrap items-center gap-3.5">
          <h1 className="min-w-[200px] flex-1 truncate text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          <FilterInput value={query} onChange={setQuery} placeholder={t('inventory.filterAll')} />
          {can.editsSomething ? <AddMenu onCreate={create} /> : null}
        </header>
        {mode === 'all' || mode === 'tag' ? (
          <nav aria-label={t('nav.tags')} className="flex flex-wrap items-center gap-1.5">
            {tags.map((entry) => (
              <TagContextMenu key={entry.id} tag={entry}>
                <WorkspaceLink
                  to={`/tags/${entry.id}`}
                  aria-current={entry.id === tagId ? 'page' : undefined}
                  className={cn(
                    'inline-flex h-[26px] items-center gap-1.5 rounded-md border px-2.5 text-[12px] transition-colors',
                    entry.id === tagId
                      ? 'border-border-strong bg-surface-elevated text-foreground'
                      : 'border-border text-muted hover:text-foreground'
                  )}
                >
                  <span
                    aria-hidden
                    className="size-1.5 rounded-full bg-border-strong"
                    style={entry.color ? { backgroundColor: entry.color } : undefined}
                  />
                  {entry.name}
                </WorkspaceLink>
              </TagContextMenu>
            ))}
            {can.editsSomething ? (
              <button
                type="button"
                onClick={() => openDialog({ type: 'tag', mode: 'create' })}
                className="h-[26px] rounded-md px-2 text-[12px] text-faint hover:text-foreground"
              >
                + {t('nav.newTag')}
              </button>
            ) : null}
          </nav>
        ) : null}
        {emptyInventory ? (
          <EmptyState
            icon={Server}
            title={t('inventory.welcome')}
            description={t('inventory.welcomeBody')}
            actionLabel={t('inventory.createFirst')}
            onAction={() => openDialog({ type: 'connection', mode: 'create' })}
            secondaryActionLabel={t('help.viewTutorial')}
            onSecondaryAction={() => navigate('/settings/manual?chapter=getting-started')}
          />
        ) : shown.length === 0 && !isLoading ? (
          <p className="py-10 text-center text-[13px] text-faint">
            {query ? t('clientPage.noMatch') : t(`inventory.empty.${mode}`)}
          </p>
        ) : (
          <InventoryTable
            title={t('inventory.count', { count: shown.length })}
            items={shown}
            showPlace="client"
            onCreate={can.editsSomething ? create : undefined}
            toolbar={mode === 'recents' ? undefined : <SortSelect />}
          />
        )}
      </div>
    </div>
  )
}
