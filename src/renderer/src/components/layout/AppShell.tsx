import { Titlebar } from '@renderer/components/layout/Titlebar'
import { WorkspaceLayout } from '@renderer/components/layout/WorkspaceLayout'
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { AccessDetailsPanel } from '@renderer/features/accesses/AccessDetailsPanel'
import { CommandPalette } from '@renderer/features/command-palette/CommandPalette'
import { ConnectionDetailsPanel } from '@renderer/features/connections/ConnectionDetailsPanel'
import { openInventoryItem } from '@renderer/features/connections/open-inventory-item'
import { WhatsNewDialog } from '@renderer/features/help/WhatsNewDialog'
import { InventoryDialogs } from '@renderer/features/inventory/InventoryDialogs'
import { LogFollowDock } from '@renderer/features/log-follow/LogFollowDock'
import { NavRail } from '@renderer/features/navigation/NavRail'
import { useFavoriteItems } from '@renderer/features/navigation/use-favorite-items'
import { HostKeyDialog } from '@renderer/features/sessions/HostKeyDialog'
import { SessionTabs } from '@renderer/features/sessions/SessionTabs'
import { SessionToolbar } from '@renderer/features/sessions/SessionToolbar'
import { SessionView } from '@renderer/features/sessions/SessionView'
import { VpnDialogs } from '@renderer/features/vpns/VpnDialogs'
import { WorkflowRunView } from '@renderer/features/workflows/WorkflowRunView'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { useSelectedAccessId, useSelectedConnectionId } from '@renderer/hooks/use-route-selection'
import { environmentStatusColor, hasEnvironmentContext } from '@renderer/lib/environment-color'
import { isApplePlatform } from '@renderer/lib/platform'
import { releaseStaleBodyPointerEvents } from '@renderer/lib/release-body-pointer-events'
import { matchesShortcut } from '@renderer/lib/shortcuts'
import { isSplittable, paneRect, visiblePanes } from '@renderer/lib/split-view'
import { toastError } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import { useCommandPaletteStore } from '@renderer/stores/command-palette-store'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import {
  type SessionTab,
  useSessionsStore,
  WORKSPACE_TAB_ID
} from '@renderer/stores/sessions-store'
import { useUiStore } from '@renderer/stores/ui-store'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet, useLocation } from 'react-router-dom'

/** Pages that live inside the clients area; the rest (VPN, History…) take the whole width. */
const CLIENT_AREA = /\/w\/[^/]+\/(dashboard|connections|favorites|recents|clients|tags)(\/|$)/
const GAP = 8

/** Connection or access opened from a list: a full page over it, the list stays mounted. */
function ItemDetailsPage(): React.JSX.Element | null {
  const { connectionId, setConnectionId } = useSelectedConnectionId()
  const { accessId, setAccessId } = useSelectedAccessId()
  const workspaceActive = useSessionsStore((s) => s.activeTabId === WORKSPACE_TAB_ID)
  const open = Boolean(connectionId || accessId)

  useEffect(() => {
    if (!open || !workspaceActive) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (target?.closest('.xterm, input, textarea, [contenteditable="true"], [role="dialog"]')) {
        return
      }
      event.preventDefault()
      setConnectionId(null)
      setAccessId(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, workspaceActive, setConnectionId, setAccessId])

  if (!open) return null
  return (
    <div className="absolute inset-0 z-10 flex min-h-0 flex-col bg-background">
      {accessId ? <AccessDetailsPanel /> : <ConnectionDetailsPanel />}
    </div>
  )
}

function paneAccent(tab: SessionTab): string | undefined {
  return tab.environmentName && hasEnvironmentContext(tab.environmentName)
    ? environmentStatusColor(tab.environmentName, tab.environmentColor)
    : undefined
}

export function AppShell(): React.JSX.Element {
  const { t } = useTranslation()
  const togglePalette = useCommandPaletteStore((s) => s.toggle)
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const canCreate = usePermissions().editsSomething
  const tabs = useSessionsStore((s) => s.tabs)
  const activeTabId = useSessionsStore((s) => s.activeTabId)
  const layout = useSessionsStore((s) => s.layout)
  const paneIds = useSessionsStore((s) => s.paneIds)
  const closeTab = useSessionsStore((s) => s.closeTab)
  const duplicateTab = useSessionsStore((s) => s.duplicateTab)
  const toggleSplit = useSessionsStore((s) => s.toggleSplit)
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  const focusAdjacentPane = useSessionsStore((s) => s.focusAdjacentPane)
  const collapsed = useUiStore((s) => s.sidebarCollapsed)
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const sessionPanelOpen = useUiStore((s) => s.sessionPanelOpen)
  const setSessionPanelOpen = useUiStore((s) => s.setSessionPanelOpen)
  const favorites = useFavoriteItems()
  const { pathname } = useLocation()

  const workspaceActive = activeTabId === WORKSPACE_TAB_ID
  const inClientArea = CLIENT_AREA.test(pathname)
  const hideClientsInSessions = useUiStore((s) => s.hideClientsInSessions)
  const showPanel = workspaceActive
    ? inClientArea && !collapsed
    : hideClientsInSessions
      ? sessionPanelOpen
      : !sessionPanelOpen
  const splittableCount = tabs.filter(isSplittable).length
  const panes = visiblePanes({ tabs, activeTabId, layout, paneIds })
  // Sessions always sit in a rounded card; the focus border only matters with two or more.
  const carded = panes.length > 0
  const split = panes.length > 1

  useEffect(() => {
    if (!workspaceActive) return
    window.setTimeout(releaseStaleBodyPointerEvents, 0)
  }, [workspaceActive])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null
      const inXterm = Boolean(target?.closest?.('.xterm'))
      const typing =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable
      const typingOutsideTerminal = typing && !inXterm
      const mod = isApplePlatform() ? event.metaKey : event.ctrlKey

      if (matchesShortcut(event, 'commandPalette')) {
        event.preventDefault()
        togglePalette()
        return
      }
      if (matchesShortcut(event, 'toggleSidebar')) {
        event.preventDefault()
        if (workspaceActive) toggleSidebar()
        else setSessionPanelOpen(!sessionPanelOpen)
        return
      }
      if (!typing && canCreate && matchesShortcut(event, 'newConnection')) {
        event.preventDefault()
        openDialog({ type: 'connection', mode: 'create' })
        return
      }
      // Ctrl+T belongs to the shell on Windows and Linux; only ⌘T on a Mac.
      if (matchesShortcut(event, 'newSession') && (!inXterm || isApplePlatform())) {
        event.preventDefault()
        togglePalette()
        return
      }
      // ⌘1…⌘9: shortcuts in the clients panel.
      if (mod && !event.shiftKey && !event.altKey && /^[1-9]$/.test(event.key)) {
        const item = favorites[Number(event.key) - 1]
        if (!item || (inXterm && !isApplePlatform())) return
        event.preventDefault()
        void openInventoryItem(item, t('inventory.openError'))
        return
      }
      if (mod && event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        focusAdjacentPane(event.key === 'ArrowRight' ? 1 : -1)
        return
      }
      if (!typingOutsideTerminal && matchesShortcut(event, 'closeTab')) {
        event.preventDefault()
        if (activeTabId !== WORKSPACE_TAB_ID) void closeTab(activeTabId)
        return
      }
      if (!typingOutsideTerminal && matchesShortcut(event, 'splitView')) {
        event.preventDefault()
        toggleSplit()
        return
      }
      if (!typingOutsideTerminal && matchesShortcut(event, 'duplicateTab')) {
        event.preventDefault()
        if (activeTabId !== WORKSPACE_TAB_ID) {
          void duplicateTab(activeTabId).catch((error: unknown) => {
            toastError(error, t('sessions.duplicateError'))
          })
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    t,
    toggleSidebar,
    togglePalette,
    openDialog,
    canCreate,
    activeTabId,
    closeTab,
    duplicateTab,
    toggleSplit,
    focusAdjacentPane,
    favorites,
    workspaceActive,
    sessionPanelOpen,
    setSessionPanelOpen
  ])

  function paneStyle(tabId: string): React.CSSProperties {
    const index = panes.indexOf(tabId)
    if (index < 0) return { display: 'none' }
    const rect = paneRect(layout, index, panes.length)
    if (!carded) return { display: 'flex', inset: 0 }
    const tab = tabs.find((entry) => entry.id === tabId)
    const accent = tab ? paneAccent(tab) : undefined
    const half = GAP / 2
    return {
      display: 'flex',
      left: `calc(${rect.x}% + ${rect.x === 0 ? GAP : half}px)`,
      top: `calc(${rect.y}% + ${rect.y === 0 ? GAP : half}px)`,
      width: `calc(${rect.w}% - ${GAP + half}px)`,
      height: `calc(${rect.h}% - ${rect.h === 100 ? GAP * 2 : GAP + half}px)`,
      boxShadow: accent ? `inset 0 2px 0 ${accent}` : undefined
    }
  }

  const pane = (tab: SessionTab, content: React.ReactNode): React.JSX.Element => (
    <div
      key={tab.id}
      data-testid={panes.includes(tab.id) && split ? `pane-${panes.indexOf(tab.id)}` : undefined}
      data-carded={carded}
      data-focused={split && tab.id === activeTabId}
      className={cn(
        'group/pane absolute flex min-h-0 min-w-0 flex-col overflow-hidden',
        carded && 'rounded-xl border border-border bg-terminal data-[focused=true]:border-[#2c3a55]'
      )}
      style={paneStyle(tab.id)}
      onPointerDown={() => {
        if (tab.id !== activeTabId && panes.includes(tab.id)) setActiveTab(tab.id)
      }}
    >
      {content}
    </div>
  )

  return (
    <TooltipProvider>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
        <Titlebar />
        <div className="flex min-h-0 flex-1">
          <NavRail />
          <WorkspaceLayout showPanel={showPanel}>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <SessionTabs />
              {workspaceActive || splittableCount < 2 ? null : <SessionToolbar />}
              <div className="relative flex min-h-0 flex-1">
                <div
                  className="relative flex min-h-0 min-w-0 flex-1"
                  style={{ display: workspaceActive ? 'flex' : 'none' }}
                >
                  <main className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background">
                    <Outlet />
                  </main>
                  {inClientArea ? <ItemDetailsPage /> : null}
                </div>
                <div
                  className={cn('absolute inset-0', carded && 'bg-background')}
                  style={{ display: workspaceActive ? 'none' : 'block' }}
                >
                  {tabs
                    .filter((tab) => tab.kind === 'session')
                    .map((tab) =>
                      pane(tab, <SessionView tab={tab} visible={panes.includes(tab.id)} />)
                    )}
                  {tabs
                    .filter((tab) => tab.kind === 'workflow-run')
                    .map((tab) => pane(tab, <WorkflowRunView tab={tab} />))}
                </div>
              </div>
            </div>
          </WorkspaceLayout>
        </div>
        <LogFollowDock />
        <CommandPalette />
        <HostKeyDialog />
        <WhatsNewDialog />
        <InventoryDialogs />
        <VpnDialogs />
      </div>
    </TooltipProvider>
  )
}
