import { ConfirmDeleteDialog } from '@renderer/components/ConfirmDeleteDialog'
import { EmptyState } from '@renderer/components/EmptyState'
import { InventoryIcon } from '@renderer/components/InventoryIcon'
import { Button } from '@renderer/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { Separator } from '@renderer/components/ui/separator'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { ConnectionContextMenu } from '@renderer/features/connections/ConnectionContextMenu'
import { DetailSection } from '@renderer/features/connections/DetailSection'
import { MarkdownNotes } from '@renderer/features/connections/MarkdownNotes'
import { OperationCard } from '@renderer/features/connections/OperationCard'
import {
  ConnectionCard,
  EventsList,
  HealthCard,
  LinkedCard,
  ServerCard,
  useServerEvents
} from '@renderer/features/connections/ServerOverview'
import { TagBadges } from '@renderer/features/connections/TagBadges'
import { ConnectionSecretsSection } from '@renderer/features/workflows/ConnectionSecretsSection'
import { EnvironmentUpdatesSection } from '@renderer/features/workflows/EnvironmentUpdatesSection'
import { startWorkflowOnConnection } from '@renderer/features/workflows/start-workflow'
import { WorkflowHubDialog } from '@renderer/features/workflows/WorkflowHubDialog'
import { WorkflowInputsDialog } from '@renderer/features/workflows/WorkflowInputsDialog'
import { WorkflowSection } from '@renderer/features/workflows/WorkflowSection'
import { useAccesses } from '@renderer/hooks/use-accesses'
import { useConnectionMonitor } from '@renderer/hooks/use-connection-health'
import {
  useConnection,
  useDeleteConnection,
  useDuplicateConnection,
  useToggleFavoriteConnection
} from '@renderer/hooks/use-connections'
import { useOrgLookup } from '@renderer/hooks/use-org-lookup'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { useSelectedConnectionId } from '@renderer/hooks/use-route-selection'
import { useConnectionTags } from '@renderer/hooks/use-tags'
import { useVpnProfiles } from '@renderer/hooks/use-vpn'
import { useWorkflows } from '@renderer/hooks/use-workflows'
import { copyToClipboard } from '@renderer/lib/clipboard'
import { environmentStatusColor, hasEnvironmentContext } from '@renderer/lib/environment-color'
import { queryKeys } from '@renderer/lib/query-keys'
import { toastError } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { openConnectionSession, sessionKindForProtocol } from '@renderer/stores/sessions-store'
import type { Workflow } from '@shared/types'
import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, FolderOpen, MoreHorizontal, MousePointerClick, Star, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ResourcesCard } from './ResourcesCard'
import { TunnelsTab } from './TunnelsTab'

export function ConnectionDetailsPanel(): React.JSX.Element {
  const { t } = useTranslation()
  const { connectionId, setConnectionId } = useSelectedConnectionId()
  const { data: connection, isLoading, isError } = useConnection(connectionId ?? undefined)
  const { data: tags = [] } = useConnectionTags(connectionId ?? undefined)
  const { resolveGroup } = useOrgLookup()
  const { data: vpnProfiles = [] } = useVpnProfiles()
  const clientVpnFor = (clientId: string | undefined) =>
    clientId ? (vpnProfiles.find((p) => p.clientId === clientId) ?? null) : null
  const can = usePermissions()
  const toggleFavorite = useToggleFavoriteConnection()
  const duplicate = useDuplicateConnection()
  const deleteConnection = useDeleteConnection()
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const queryClient = useQueryClient()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [connecting, setConnecting] = useState(false)
  const [hubOpen, setHubOpen] = useState(false)
  const [pendingWorkflow, setPendingWorkflow] = useState<Workflow | null>(null)
  const { data: groupWorkflows = [] } = useWorkflows(connection?.groupId)
  const [tab, setTab] = useState<
    'overview' | 'accesses' | 'workflows' | 'tunnels' | 'notes' | 'history'
  >('overview')
  const monitor = useConnectionMonitor(connectionId ?? undefined)
  const { data: linkedAccesses = [] } = useAccesses(
    connection?.groupId ? { groupId: connection.groupId } : undefined
  )
  const recentEvents = useServerEvents(connectionId ?? '', 5)
  const allEvents = useServerEvents(connectionId ?? '')

  async function handleConnect(as?: 'sftp'): Promise<void> {
    if (!connection) return
    setConnecting(true)
    try {
      const protocol = as ?? connection.protocol
      await openConnectionSession(connection.id, {
        title: as ? `${connection.name} (${t('server.files').toLowerCase()})` : connection.name,
        protocol,
        sessionKind: sessionKindForProtocol(protocol),
        username: connection.username,
        host: connection.host,
        as
      })
    } catch (error) {
      toastError(error, 'Não foi possível conectar. Verifique a senha salva e tente novamente.')
    } finally {
      setConnecting(false)
    }
  }

  async function handleRunWorkflow(workflow: Workflow): Promise<void> {
    if (!connection) return
    if (workflow.definition.inputs.length > 0) {
      setPendingWorkflow(workflow)
      return
    }
    await startWorkflowOnConnection({ workflow, connectionId: connection.id })
  }

  if (!connectionId) {
    return (
      <EmptyState
        icon={MousePointerClick}
        title="Selecione uma conexão"
        description="Escolha um item na lista para ver acesso, organização e metadados."
      />
    )
  }

  if (isLoading) {
    return (
      <div className="space-y-4 overflow-hidden p-4">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <Separator />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    )
  }

  if (isError || !connection) {
    return (
      <EmptyState
        icon={MousePointerClick}
        title="Conexão não encontrada"
        description="O item selecionado pode ter sido removido."
      />
    )
  }

  const org = resolveGroup(connection.groupId)
  const clientVpn = clientVpnFor(org.client?.id)
  const envColor =
    org.environment && hasEnvironmentContext(org.environment.name)
      ? environmentStatusColor(org.environment.name, org.environment.color)
      : null
  const canEdit = can.edit({
    clientId: org.client?.id,
    environmentId: org.environment?.id,
    groupId: connection.groupId,
    connectionId: connection.id
  })

  return (
    <>
      <ConnectionContextMenu connection={connection}>
        <div
          className="@container flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background"
          data-testid="connection-details-panel"
        >
          <header
            className="shrink-0 px-8 pt-5 pb-2"
            style={envColor ? { boxShadow: `inset 0 2px 0 ${envColor}` } : undefined}
          >
            <nav
              aria-label={t('connection.details.path')}
              className="mb-3 flex min-w-0 items-center gap-2 text-[12px] text-faint"
            >
              <span className="truncate">{org.client?.name ?? '—'}</span>
              {org.environment ? (
                <>
                  <span aria-hidden>/</span>
                  <span className="shrink-0" style={envColor ? { color: envColor } : undefined}>
                    {org.environment.name}
                  </span>
                </>
              ) : null}
              {org.group ? (
                <>
                  <span aria-hidden>/</span>
                  <span className="truncate">{org.group.name}</span>
                </>
              ) : null}
            </nav>
            <div className="flex flex-wrap items-center gap-3.5">
              <span
                className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-surface-elevated text-muted"
                style={
                  connection.color
                    ? { color: connection.color, backgroundColor: `${connection.color}18` }
                    : undefined
                }
              >
                <InventoryIcon
                  className="size-5"
                  icon={connection.icon}
                  protocol={connection.protocol}
                />
              </span>
              <div className="min-w-[16rem] flex-1">
                <div className="flex min-w-0 flex-wrap items-center gap-3">
                  <h2 className="min-w-0 truncate text-2xl font-semibold tracking-tight text-foreground">
                    {connection.name}
                  </h2>
                  {org.environment ? (
                    <span
                      className="flex items-center gap-1.5 text-xs font-semibold"
                      style={envColor ? { color: envColor } : undefined}
                    >
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: envColor ?? 'currentColor' }}
                      />
                      {org.environment.name}
                    </span>
                  ) : null}
                  {monitor?.enabled && monitor.lastStatus ? (
                    <span
                      className={cn(
                        'flex items-center gap-1.5 text-xs',
                        monitor.lastStatus === 'up' ? 'text-emerald-400' : 'text-red-400'
                      )}
                      data-testid="server-status"
                    >
                      <span className="size-1.5 rounded-full bg-current" />
                      {monitor.lastStatus === 'up' ? t('server.up') : t('server.down')}
                    </span>
                  ) : null}
                  {tags.length > 0 ? <TagBadges tags={tags} /> : null}
                </div>
                <p className="mt-1 truncate font-mono text-xs text-muted">
                  {connection.username ? `${connection.username}@` : ''}
                  {connection.host}:{connection.port}
                  {connection.vpnRequired && clientVpn
                    ? ` · ${t('server.viaVpn', { name: clientVpn.name })}`
                    : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  aria-label={
                    connection.isFavorite ? 'Remover dos favoritos' : 'Adicionar aos favoritos'
                  }
                  disabled={toggleFavorite.isPending}
                  onClick={() => toggleFavorite.mutate(connection.id)}
                >
                  <Star
                    className={
                      connection.isFavorite
                        ? 'size-4 fill-amber-400 text-amber-400'
                        : 'size-4 text-muted'
                    }
                  />
                </Button>
                {connection.protocol === 'ssh' ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={connecting}
                    onClick={() => void handleConnect('sftp')}
                    data-testid="server-files"
                  >
                    <FolderOpen aria-hidden />
                    {t('server.files')}
                  </Button>
                ) : null}
                <div className="flex">
                  <Button
                    type="button"
                    variant="default"
                    className="rounded-r-none"
                    disabled={connecting || !sessionKindForProtocol(connection.protocol)}
                    onClick={() => void handleConnect()}
                    data-testid="connect-button"
                  >
                    {connecting
                      ? t('server.connecting')
                      : t('server.connectAs', { protocol: connection.protocol.toUpperCase() })}
                  </Button>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        type="button"
                        variant="default"
                        size="icon"
                        className="rounded-l-none border-l border-l-background/20"
                        disabled={connection.protocol !== 'ssh'}
                        aria-label="Workflows da conexão"
                        data-testid="connect-split-chevron"
                      >
                        <ChevronDown className="size-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" data-testid="connect-split-menu">
                      {groupWorkflows.map((workflow) => (
                        <DropdownMenuItem
                          key={workflow.id}
                          onSelect={() => void handleRunWorkflow(workflow)}
                        >
                          {workflow.name}
                        </DropdownMenuItem>
                      ))}
                      {groupWorkflows.length === 0 ? (
                        <DropdownMenuItem disabled>Nenhum workflow</DropdownMenuItem>
                      ) : null}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        data-testid="connect-split-manage"
                        onSelect={() => setHubOpen(true)}
                      >
                        Gerenciar workflows…
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button type="button" variant="ghost" size="icon" aria-label="Mais ações">
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {canEdit ? (
                      <>
                        <DropdownMenuItem
                          onSelect={() =>
                            openDialog({ type: 'connection', mode: 'edit', id: connection.id })
                          }
                        >
                          {t('server.edit')}
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => duplicate.mutate(connection.id)}>
                          Duplicar
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                      </>
                    ) : null}
                    <DropdownMenuItem
                      onSelect={() => void copyToClipboard(connection.host, 'Host')}
                    >
                      Copiar IP
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      disabled={!connection.username}
                      onSelect={() =>
                        connection.username
                          ? void copyToClipboard(connection.username, 'Usuário')
                          : undefined
                      }
                    >
                      Copiar usuário
                    </DropdownMenuItem>
                    {canEdit ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onSelect={() => setConfirmOpen(true)}
                        >
                          Excluir
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Fechar detalhes"
                  title="Fechar"
                  onClick={() => setConnectionId(null)}
                >
                  <X className="size-4" />
                </Button>
              </div>
            </div>

            <div
              role="tablist"
              aria-label={t('server.tabs')}
              className="mt-5 flex gap-6 border-b border-border"
            >
              {(
                [
                  ['overview', t('server.tab.overview'), null],
                  ['accesses', t('server.tab.accesses'), linkedAccesses.length],
                  ['workflows', t('server.tab.workflows'), groupWorkflows.length],
                  ['tunnels', t('server.tab.tunnels'), null],
                  ['notes', t('server.tab.notes'), null],
                  ['history', t('server.tab.history'), null]
                ] as const
              )
                .filter(([id]) => id !== 'tunnels' || connection.protocol === 'ssh')
                .map(([id, label, count]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={tab === id}
                    onClick={() => setTab(id)}
                    data-testid={`server-tab-${id}`}
                    className={cn(
                      '-mb-px border-b-2 pb-2.5 text-[13px] transition-colors',
                      tab === id
                        ? 'border-accent font-semibold text-foreground'
                        : 'border-transparent text-muted hover:text-foreground'
                    )}
                  >
                    {label}
                    {count ? <span className="ml-1.5 font-normal text-faint">{count}</span> : null}
                  </button>
                ))}
            </div>
          </header>

          <ScrollArea className="min-h-0 min-w-0 flex-1 overflow-hidden">
            <div className="flex min-w-0 flex-col gap-4 px-8 pt-5 pb-6" role="tabpanel">
              {tab === 'overview' ? (
                <>
                  <div className="flex flex-col items-start gap-4 @5xl:flex-row">
                    <div className="flex w-full min-w-0 flex-1 flex-col gap-4">
                      <ConnectionCard
                        connection={connection}
                        clientId={org.client?.id}
                        onEdit={
                          canEdit
                            ? () =>
                                openDialog({ type: 'connection', mode: 'edit', id: connection.id })
                            : undefined
                        }
                      />
                      <WorkflowSection
                        groupId={connection.groupId}
                        connectionId={connection.id}
                        connectionProtocol={connection.protocol}
                      />
                      {connection.links.length > 0 ||
                      connection.checklist.length > 0 ||
                      connection.logFiles.length > 0 ? (
                        <OperationCard connection={connection} />
                      ) : null}
                      <EnvironmentUpdatesSection environmentId={org.environment?.id ?? null} />
                    </div>
                    <aside className="flex w-full shrink-0 flex-col gap-4 @5xl:w-[22rem]">
                      <HealthCard connectionId={connection.id} />
                      {connection.protocol === 'ssh' ? (
                        <ResourcesCard connectionId={connection.id} />
                      ) : null}
                      <LinkedCard connection={connection} clientId={org.client?.id} />
                      <ServerCard
                        title={t('server.events.title')}
                        action={
                          <button
                            type="button"
                            className="text-xs text-accent hover:underline"
                            onClick={() => setTab('history')}
                          >
                            {t('server.events.all')}
                          </button>
                        }
                      >
                        <EventsList events={recentEvents} />
                      </ServerCard>
                    </aside>
                  </div>
                </>
              ) : null}

              {tab === 'tunnels' ? <TunnelsTab connectionId={connection.id} /> : null}

              {tab === 'accesses' ? (
                <div className="flex flex-col gap-4">
                  <LinkedCard connection={connection} clientId={org.client?.id} />
                  <ConnectionSecretsSection connectionId={connection.id} />
                </div>
              ) : null}

              {tab === 'workflows' ? (
                <>
                  <WorkflowSection
                    groupId={connection.groupId}
                    connectionId={connection.id}
                    connectionProtocol={connection.protocol}
                  />
                  <EnvironmentUpdatesSection environmentId={org.environment?.id ?? null} />
                </>
              ) : null}

              {tab === 'notes' ? (
                <DetailSection title={t('server.tab.notes')}>
                  <MarkdownNotes
                    notes={connection.notes ?? ''}
                    onSave={
                      canEdit
                        ? async (notes) => {
                            await window.north.connections.update(connection.id, { notes })
                            void queryClient.invalidateQueries({
                              queryKey: queryKeys.connections.all
                            })
                          }
                        : undefined
                    }
                  />
                </DetailSection>
              ) : null}

              {tab === 'history' ? (
                <ServerCard title={t('server.tab.history')}>
                  <EventsList events={allEvents} />
                </ServerCard>
              ) : null}
            </div>
          </ScrollArea>
        </div>
      </ConnectionContextMenu>

      <ConfirmDeleteDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Excluir conexão?"
        description={`A conexão “${connection.name}” será removida permanentemente.`}
        confirming={deleteConnection.isPending}
        onConfirm={async () => {
          await deleteConnection.mutateAsync(connection.id)
          setConnectionId(null)
          setConfirmOpen(false)
        }}
      />

      <WorkflowHubDialog groupId={connection.groupId} open={hubOpen} onOpenChange={setHubOpen} />

      {pendingWorkflow ? (
        <WorkflowInputsDialog
          workflow={pendingWorkflow}
          connectionId={connection.id}
          open={Boolean(pendingWorkflow)}
          onOpenChange={(open) => {
            if (!open) setPendingWorkflow(null)
          }}
          onConfirm={async (inputValues) => {
            const workflow = pendingWorkflow
            setPendingWorkflow(null)
            await startWorkflowOnConnection({
              workflow,
              connectionId: connection.id,
              inputValues
            })
          }}
        />
      ) : null}
    </>
  )
}
