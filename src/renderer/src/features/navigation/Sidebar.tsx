import { NameDialog } from '@renderer/components/NameDialog'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { CreateAgentWorkspaceDialog } from '@renderer/features/agents/CreateAgentWorkspaceDialog'
import { CollectionTransferDialog } from '@renderer/features/api/CollectionTransferDialog'
import { AgentWorkspacesList } from '@renderer/features/navigation/AgentWorkspacesList'
import { ApisTree } from '@renderer/features/navigation/ApisTree'
import { ClientTree } from '@renderer/features/navigation/ClientTree'
import { ProfileChip } from '@renderer/features/navigation/ProfileChip'
import { SidebarSection } from '@renderer/features/navigation/SidebarSection'
import { TagList } from '@renderer/features/navigation/TagList'
import { useCreateApiCollection } from '@renderer/hooks/use-api'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { shortcutDisplayLabel } from '@renderer/lib/shortcuts'
import { cn } from '@renderer/lib/utils'
import { useCommandPaletteStore } from '@renderer/stores/command-palette-store'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { openApiStudioTab } from '@renderer/stores/sessions-store'
import { useUiStore } from '@renderer/stores/ui-store'
import { FolderInput, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

export function Sidebar(): React.JSX.Element {
  const { t } = useTranslation()
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const clientsExpanded = useUiStore((s) => s.sidebarClientsExpanded)
  const apisExpanded = useUiStore((s) => s.sidebarApisExpanded)
  const agentsExpanded = useUiStore((s) => s.sidebarAgentsExpanded)
  const tagsExpanded = useUiStore((s) => s.sidebarTagsExpanded)
  const openPalette = useCommandPaletteStore((s) => s.toggle)
  const setSidebarClientsExpanded = useUiStore((s) => s.setSidebarClientsExpanded)
  const setSidebarApisExpanded = useUiStore((s) => s.setSidebarApisExpanded)
  const setSidebarAgentsExpanded = useUiStore((s) => s.setSidebarAgentsExpanded)
  const setSidebarTagsExpanded = useUiStore((s) => s.setSidebarTagsExpanded)
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const can = usePermissions()
  const createCollection = useCreateApiCollection()
  const [nameKind, setNameKind] = useState<'create' | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const [agentDialogOpen, setAgentDialogOpen] = useState(false)

  return (
    <aside className="flex h-full min-h-0 w-full flex-col overflow-hidden border-r border-border bg-surface">
      <ScrollArea className="min-h-0 flex-1">
        <div
          className={cn(
            'flex flex-col gap-3',
            collapsed ? 'items-center px-1 py-2' : 'items-stretch p-2'
          )}
        >
          {collapsed ? null : (
            <button
              type="button"
              data-testid="sidebar-search"
              onClick={openPalette}
              className="flex h-8 w-full items-center gap-2 rounded-lg border border-border bg-background px-2.5 text-left text-[12px] text-muted transition-colors hover:border-grid-line hover:text-foreground"
            >
              <Search className="size-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{t('nav.search')}</span>
              <kbd className="shrink-0 rounded border border-border px-1 font-mono text-[10px]">
                {shortcutDisplayLabel('commandPalette')}
              </kbd>
            </button>
          )}

          <SidebarSection
            title={t('nav.clients')}
            collapsed={collapsed}
            addLabel={t('nav.newClient')}
            onAdd={
              can.createClient ? () => openDialog({ type: 'client', mode: 'create' }) : undefined
            }
            expandable
            expanded={clientsExpanded}
            onExpandedChange={setSidebarClientsExpanded}
          >
            <ClientTree collapsed={collapsed} />
          </SidebarSection>

          <div
            className={cn('h-px shrink-0 bg-border/60', collapsed ? 'w-6' : 'w-full')}
            aria-hidden
          />

          <SidebarSection
            title={t('nav.apis')}
            collapsed={collapsed}
            addLabel={t('api.studio.newCollection')}
            onAdd={() => setNameKind('create')}
            extraAction={{
              label: t('api.transfer.importExport'),
              icon: FolderInput,
              onClick: () => setTransferOpen(true)
            }}
            expandable
            expanded={apisExpanded}
            onExpandedChange={setSidebarApisExpanded}
          >
            <ApisTree
              collapsed={collapsed}
              onCreate={() => setNameKind('create')}
              onImport={() => setTransferOpen(true)}
            />
          </SidebarSection>

          <div
            className={cn('h-px shrink-0 bg-border/60', collapsed ? 'w-6' : 'w-full')}
            aria-hidden
          />

          <SidebarSection
            title={t('nav.agents')}
            collapsed={collapsed}
            addLabel={t('agents.newWorkspace')}
            onAdd={() => setAgentDialogOpen(true)}
            expandable
            expanded={agentsExpanded}
            onExpandedChange={setSidebarAgentsExpanded}
          >
            <AgentWorkspacesList collapsed={collapsed} />
          </SidebarSection>

          <div
            className={cn('h-px shrink-0 bg-border/60', collapsed ? 'w-6' : 'w-full')}
            aria-hidden
          />

          <SidebarSection
            title={t('nav.tags')}
            collapsed={collapsed}
            addLabel={t('nav.newTag')}
            onAdd={
              can.editsSomething ? () => openDialog({ type: 'tag', mode: 'create' }) : undefined
            }
            expandable
            expanded={tagsExpanded}
            onExpandedChange={setSidebarTagsExpanded}
          >
            <TagList collapsed={collapsed} />
          </SidebarSection>
        </div>
      </ScrollArea>

      <div
        className={cn(
          'shrink-0 border-t border-border',
          collapsed ? 'flex flex-col items-center gap-2 py-2' : 'flex flex-col gap-1 p-2'
        )}
      >
        <ProfileChip collapsed={collapsed} />
      </div>

      <NameDialog
        open={nameKind !== null}
        onOpenChange={(open) => {
          if (!open) setNameKind(null)
        }}
        title={t('api.studio.newCollection')}
        showScope
        confirmLabel={t('common.create')}
        onSubmit={(input) => {
          createCollection.mutate(
            { clientId: input.clientId, name: input.name },
            {
              onSuccess: (collection) => {
                openApiStudioTab({
                  collectionId: collection.id,
                  collectionName: collection.name,
                  clientId: collection.clientId,
                  title: collection.name
                })
              }
            }
          )
        }}
      />
      <CollectionTransferDialog open={transferOpen} onOpenChange={setTransferOpen} />
      <CreateAgentWorkspaceDialog open={agentDialogOpen} onOpenChange={setAgentDialogOpen} />
    </aside>
  )
}
