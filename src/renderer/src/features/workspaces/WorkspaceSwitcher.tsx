import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { useClients } from '@renderer/hooks/use-clients'
import { useLocalProfile } from '@renderer/hooks/use-local-profile'
import { usePermissions } from '@renderer/hooks/use-permissions'
import {
  useCurrentWorkspace,
  useRemoveOrganization,
  useWorkspaces
} from '@renderer/hooks/use-workspaces'
import { initials } from '@renderer/lib/initials'
import { formatIpcError } from '@renderer/lib/ipc-error'
import { matchesShortcut, shortcutDisplayLabel } from '@renderer/lib/shortcuts'
import { cn } from '@renderer/lib/utils'
import {
  LOCAL_WORKSPACE_ID,
  stripWorkspacePrefix,
  workspacePath
} from '@renderer/lib/workspace-paths'
import type { Workspace } from '@shared/types'
import { ChevronDown, Copy, LogOut, Plus, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { AddOrganizationDialog } from './AddOrganizationDialog'
import { CopyFromPersonalDialog } from './CopyFromPersonalDialog'

const MARK_COLORS = ['#2dd4bf', '#a78bfa', '#fb923c', '#f472b6', '#a3e635']

/** Square mark: the accent for "mine", a stable color for each organization. */
function WorkspaceMark({
  workspace,
  size
}: {
  workspace: Workspace | null
  size: 'sm' | 'md'
}): React.JSX.Element {
  const { initials: mine } = useLocalProfile()
  const organization = workspace?.kind === 'organization' ? workspace : null
  const hash = [...(organization?.id ?? '')].reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
  return (
    <span
      aria-hidden
      className={cn(
        'flex shrink-0 items-center justify-center bg-accent text-[11px] font-bold text-accent-foreground uppercase',
        size === 'sm' ? 'size-6 rounded-[7px]' : 'size-7 rounded-lg'
      )}
      style={
        organization
          ? { backgroundColor: MARK_COLORS[hash % MARK_COLORS.length], color: '#0a0e17' }
          : undefined
      }
    >
      {organization ? initials(organization.name) : mine}
    </span>
  )
}

function serverHost(workspace: Workspace): string {
  try {
    return new URL(workspace.serverUrl ?? '').host
  } catch {
    return workspace.serverUrl ?? ''
  }
}

/** Top of the clients panel: which workspace is open, and the list to change it (ADR 0018 §3). */
export function WorkspaceSwitcher(): React.JSX.Element {
  const { t } = useTranslation()
  const current = useCurrentWorkspace()
  const { data: workspaces = [] } = useWorkspaces()
  const navigate = useNavigate()
  const location = useLocation()
  const label = current ? workspaceLabel(current, t) : t('workspaces.title')
  const personal = workspaces.filter((w) => w.kind === 'local')
  const organizations = workspaces.filter((w) => w.kind === 'organization')
  const inOrganization = current?.kind === 'organization'
  const { data: clients = [] } = useClients()
  const [open, setOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [copying, setCopying] = useState(false)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!matchesShortcut(event, 'workspaces')) return
      event.preventDefault()
      setOpen((value) => !value)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  // The organization being left: the open one, or any row of the list (its
  // server may be gone for good, so leaving must not require opening it).
  const [leaving, setLeaving] = useState<Workspace | null>(null)
  const remove = useRemoveOrganization()
  const can = usePermissions()

  const leave = async (): Promise<void> => {
    if (!leaving) return
    try {
      await remove.mutateAsync(leaving.id)
      const wasCurrent = leaving.id === current?.id
      setLeaving(null)
      if (wasCurrent) void navigate(workspacePath(LOCAL_WORKSPACE_ID, '/dashboard'))
    } catch (error) {
      toast.error(formatIpcError(error))
    }
  }

  const select = (id: string): void => {
    if (id === current?.id) return
    void navigate(workspacePath(id, stripWorkspacePrefix(location.pathname)))
  }

  return (
    <>
      <DropdownMenu open={open} onOpenChange={setOpen}>
        <DropdownMenuTrigger
          data-testid="workspace-switcher"
          data-kind={current?.kind ?? 'local'}
          aria-label={`${t('workspaces.title')}: ${label}`}
          className={cn(
            'mx-3 mt-3 mb-2 flex h-[42px] shrink-0 items-center gap-2.5 rounded-[10px] border border-border bg-background px-2.5 text-left text-[13px] transition-colors hover:border-border-strong',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
          )}
        >
          <WorkspaceMark workspace={current} size="sm" />
          <span className="flex min-w-0 flex-1 flex-col leading-tight">
            <span className="truncate font-semibold text-foreground">{label}</span>
            <span className="truncate text-[11px] text-faint">
              {current?.kind === 'organization' ? serverHost(current) : t('workspaces.onComputer')}
            </span>
          </span>
          <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          sideOffset={6}
          className="w-[330px] rounded-xl border-border-strong bg-surface p-2 text-[13px]"
        >
          <DropdownMenuLabel className="flex items-center px-2.5 py-1.5 text-[11px] font-semibold text-faint">
            <span className="flex-1">{t('workspaces.list')}</span>
            <kbd className="rounded border border-border px-1.5 font-sans text-[10.5px] font-normal">
              {shortcutDisplayLabel('workspaces')}
            </kbd>
          </DropdownMenuLabel>
          {[...personal, ...organizations].map((workspace) => (
            <div key={workspace.id} className="group/row relative">
              <DropdownMenuItem
                data-testid={`workspace-option-${workspace.id}`}
                onSelect={() => select(workspace.id)}
                className={cn(
                  'gap-2.5 rounded-[9px] px-2.5 py-2',
                  workspace.id === current?.id && 'bg-surface-elevated/60',
                  workspace.kind === 'organization' && 'pr-9'
                )}
              >
                <WorkspaceMark workspace={workspace} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">
                    {workspaceLabel(workspace, t)}
                  </span>
                  <span className="block truncate text-[12px] text-faint">
                    {workspace.kind === 'organization'
                      ? `North Server · ${workspace.userEmail ?? serverHost(workspace)}`
                      : t('workspaces.onComputer')}
                    {workspace.id === current?.id
                      ? ` · ${t('workspaces.clientCount', { count: clients.length })}`
                      : ''}
                  </span>
                </span>
                {workspace.id === current?.id ? (
                  <span className="text-[11px] text-emerald-500">{t('workspaces.current')}</span>
                ) : null}
              </DropdownMenuItem>
              {workspace.kind === 'organization' ? (
                <DropdownMenuItem
                  data-testid={`workspace-leave-${workspace.id}`}
                  aria-label={t('workspaces.leaveNamed', { name: workspace.name })}
                  title={t('workspaces.leaveNamed', { name: workspace.name })}
                  onSelect={() => setLeaving(workspace)}
                  className="absolute top-1/2 right-1.5 size-7 -translate-y-1/2 justify-center rounded-md p-0 text-faint hover:text-red-400 focus:bg-border data-[highlighted]:bg-border data-[highlighted]:text-red-400"
                >
                  <LogOut className="size-3.5" aria-hidden />
                </DropdownMenuItem>
              ) : null}
            </div>
          ))}
          <DropdownMenuSeparator className="my-1.5" />
          <DropdownMenuItem
            data-testid="workspace-add-organization"
            onSelect={() => setAdding(true)}
            className="h-[34px] rounded-lg px-2.5"
          >
            <Plus className="size-3.5" aria-hidden />
            {t('workspaces.addOrganization')}
          </DropdownMenuItem>
          {inOrganization ? (
            <DropdownMenuItem
              data-testid="workspace-copy-from"
              onSelect={() => setCopying(true)}
              className="h-[34px] rounded-lg px-2.5"
            >
              <Copy className="size-3.5" aria-hidden />
              {t('workspaces.copyClients')}
            </DropdownMenuItem>
          ) : null}
          {inOrganization && can.isAdmin && current?.serverUrl ? (
            <DropdownMenuItem
              data-testid="workspace-admin-panel"
              onSelect={() =>
                window.open(`${current.serverUrl}/admin`, '_blank', 'noopener,noreferrer')
              }
              className="h-[34px] rounded-lg px-2.5"
            >
              <ShieldCheck className="size-3.5" aria-hidden />
              {t('workspaces.adminPanel')}
            </DropdownMenuItem>
          ) : null}
          {inOrganization ? (
            <DropdownMenuItem
              data-testid="workspace-leave"
              onSelect={() => setLeaving(current)}
              className="h-[34px] rounded-lg px-2.5"
            >
              <LogOut className="size-3.5" aria-hidden />
              {t('workspaces.leave')}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {inOrganization ? <CopyFromPersonalDialog open={copying} onOpenChange={setCopying} /> : null}
      <AddOrganizationDialog open={adding} onOpenChange={setAdding} />
      <AlertDialog
        open={leaving !== null}
        onOpenChange={(open) => {
          if (!open) setLeaving(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('workspaces.leaveTitle', { name: leaving?.name ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>{t('workspaces.leaveBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>
              {t('workspaces.leaveCancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={remove.isPending}
              onClick={(event) => {
                event.preventDefault()
                void leave()
              }}
            >
              {t('workspaces.leaveConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

/** The built-in local row is stored as "Pessoal"; show it in the UI language instead. */
function workspaceLabel(workspace: Workspace, t: (key: string) => string): string {
  return workspace.kind === 'local' ? t('workspaces.personal') : workspace.name
}
