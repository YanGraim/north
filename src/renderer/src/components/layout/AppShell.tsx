import { ResizablePanels } from '@renderer/components/layout/ResizablePanels'
import { Titlebar } from '@renderer/components/layout/Titlebar'
import { WorkspaceLayout } from '@renderer/components/layout/WorkspaceLayout'
import { TooltipProvider } from '@renderer/components/ui/tooltip'
import { CommandPalette } from '@renderer/features/command-palette/CommandPalette'
import { WhatsNewDialog } from '@renderer/features/help/WhatsNewDialog'
import { InventoryDialogs } from '@renderer/features/inventory/InventoryDialogs'
import { LogFollowDock } from '@renderer/features/log-follow/LogFollowDock'
import { NavRail } from '@renderer/features/navigation/NavRail'
import { HostKeyDialog } from '@renderer/features/sessions/HostKeyDialog'
import { SessionTabs } from '@renderer/features/sessions/SessionTabs'
import { SessionView } from '@renderer/features/sessions/SessionView'
import { VpnDialogs } from '@renderer/features/vpns/VpnDialogs'
import { WorkflowRunView } from '@renderer/features/workflows/WorkflowRunView'
import { usePermissions } from '@renderer/hooks/use-permissions'
import { releaseStaleBodyPointerEvents } from '@renderer/lib/release-body-pointer-events'
import { matchesShortcut } from '@renderer/lib/shortcuts'
import { normalizeSplit } from '@renderer/lib/split-view'
import { toastError } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import { useCommandPaletteStore } from '@renderer/stores/command-palette-store'
import { useInventoryDialogsStore } from '@renderer/stores/inventory-dialogs-store'
import { useSessionsStore, WORKSPACE_TAB_ID } from '@renderer/stores/sessions-store'
import { useUiStore } from '@renderer/stores/ui-store'
import { useEffect } from 'react'
import { Outlet, useMatch } from 'react-router-dom'

export function AppShell(): React.JSX.Element {
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const togglePalette = useCommandPaletteStore((s) => s.toggle)
  const openDialog = useInventoryDialogsStore((s) => s.open)
  const canCreate = usePermissions().editsSomething
  const activeTabId = useSessionsStore((s) => s.activeTabId)
  const tabs = useSessionsStore((s) => s.tabs)
  const closeTab = useSessionsStore((s) => s.closeTab)
  const duplicateTab = useSessionsStore((s) => s.duplicateTab)
  const dashboardMatch = useMatch('/w/:workspaceId/dashboard')
  const historyMatch = useMatch('/w/:workspaceId/history')
  const manualMatch = useMatch('/w/:workspaceId/settings/manual')
  const vpnsMatch = useMatch('/w/:workspaceId/vpns')
  const isFullBleed = Boolean(dashboardMatch || historyMatch || manualMatch || vpnsMatch)
  const workspaceActive = activeTabId === WORKSPACE_TAB_ID
  const rawSplitTabId = useSessionsStore((s) => s.splitTabId)
  const toggleSplit = useSessionsStore((s) => s.toggleSplit)
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  const splitTabId = normalizeSplit(tabs, activeTabId, rawSplitTabId)

  /** Where a non-Panel tab sits: whole area, left or right half, or hidden. */
  function paneStyle(tabId: string): React.CSSProperties {
    if (splitTabId && tabId === activeTabId) {
      return {
        display: 'flex',
        left: 0,
        right: '50%',
        borderRight: '1px solid var(--color-border)'
      }
    }
    if (splitTabId && tabId === splitTabId) return { display: 'flex', left: '50%', right: 0 }
    return { display: activeTabId === tabId ? 'flex' : 'none', left: 0, right: 0 }
  }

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
      // xterm uses a textarea; session shortcuts still apply when the terminal is focused.
      const typingOutsideTerminal = typing && !inXterm

      if (matchesShortcut(event, 'commandPalette')) {
        event.preventDefault()
        togglePalette()
        return
      }

      if (matchesShortcut(event, 'toggleSidebar')) {
        event.preventDefault()
        toggleSidebar()
        return
      }

      if (!typing && canCreate && matchesShortcut(event, 'newConnection')) {
        event.preventDefault()
        openDialog({ type: 'connection', mode: 'create' })
        return
      }

      if (!typingOutsideTerminal && matchesShortcut(event, 'closeTab')) {
        event.preventDefault()
        if (activeTabId !== WORKSPACE_TAB_ID) {
          void closeTab(activeTabId)
        }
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
            toastError(error instanceof Error ? error.message : 'Falha ao duplicar sessão')
          })
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [
    toggleSidebar,
    togglePalette,
    openDialog,
    canCreate,
    activeTabId,
    closeTab,
    duplicateTab,
    toggleSplit
  ])

  return (
    <TooltipProvider>
      <div className="flex h-screen w-screen flex-col overflow-hidden bg-background text-foreground">
        <Titlebar />
        <div className="flex min-h-0 flex-1">
          <NavRail />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
            <SessionTabs />
            <div className="relative flex min-h-0 flex-1">
              <div
                className="flex min-h-0 min-w-0 flex-1"
                style={{ display: workspaceActive ? 'flex' : 'none' }}
              >
                <WorkspaceLayout>
                  {isFullBleed ? (
                    <main className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-background">
                      <Outlet />
                    </main>
                  ) : (
                    <ResizablePanels>
                      <Outlet />
                    </ResizablePanels>
                  )}
                </WorkspaceLayout>
              </div>

              {tabs
                .filter((tab) => tab.kind === 'session')
                .map((tab) => (
                  <div
                    key={tab.id}
                    data-testid={
                      splitTabId && (tab.id === activeTabId || tab.id === splitTabId)
                        ? `split-pane-${tab.id === activeTabId ? 'left' : 'right'}`
                        : undefined
                    }
                    className={cn(
                      'absolute inset-y-0 flex h-full min-h-0 min-w-0 flex-col',
                      splitTabId &&
                        tab.id === activeTabId &&
                        'shadow-[inset_0_2px_0_var(--color-accent)]'
                    )}
                    style={paneStyle(tab.id)}
                    onPointerDown={() => {
                      if (splitTabId === tab.id) setActiveTab(tab.id)
                    }}
                  >
                    <SessionView
                      tab={tab}
                      visible={activeTabId === tab.id || splitTabId === tab.id}
                    />
                  </div>
                ))}

              {tabs
                .filter((tab) => tab.kind === 'workflow-run')
                .map((tab) => (
                  <div
                    key={tab.id}
                    data-testid={
                      splitTabId && (tab.id === activeTabId || tab.id === splitTabId)
                        ? `split-pane-${tab.id === activeTabId ? 'left' : 'right'}`
                        : undefined
                    }
                    className={cn(
                      'absolute inset-y-0 flex h-full min-h-0 min-w-0 flex-col',
                      splitTabId &&
                        tab.id === activeTabId &&
                        'shadow-[inset_0_2px_0_var(--color-accent)]'
                    )}
                    style={paneStyle(tab.id)}
                    onPointerDown={() => {
                      if (splitTabId === tab.id) setActiveTab(tab.id)
                    }}
                  >
                    <WorkflowRunView tab={tab} />
                  </div>
                ))}
            </div>
          </div>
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
