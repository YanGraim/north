import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup
} from '@renderer/components/ui/resizable'
import { ClientsPanel } from '@renderer/features/navigation/ClientsPanel'
import { useEffect } from 'react'
import { useDefaultLayout, usePanelRef } from 'react-resizable-panels'

/** Clients panel (252px, resizable) to the left of tabs and content; folds away to nothing. */
export function WorkspaceLayout({
  showPanel,
  children
}: {
  showPanel: boolean
  children: React.ReactNode
}): React.JSX.Element {
  const panelRef = usePanelRef()
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: 'north-clients-panel-v2',
    storage: localStorage
  })

  useEffect(() => {
    const panel = panelRef.current
    if (!panel) return
    if (showPanel && panel.isCollapsed()) panel.expand()
    if (!showPanel && !panel.isCollapsed()) panel.collapse()
  }, [showPanel, panelRef])

  return (
    <ResizablePanelGroup
      id="north-clients-panel-v2"
      orientation="horizontal"
      className="min-h-0 min-w-0 flex-1"
      defaultLayout={defaultLayout}
      onLayoutChanged={onLayoutChanged}
    >
      <ResizablePanel
        id="clients"
        panelRef={panelRef}
        minSize={220}
        defaultSize={252}
        maxSize={380}
        collapsible
        collapsedSize={0}
        className="min-h-0 min-w-0 overflow-hidden"
      >
        {showPanel ? <ClientsPanel /> : null}
      </ResizablePanel>
      <ResizableHandle className={showPanel ? undefined : 'hidden'} />
      <ResizablePanel id="main" minSize="40%" className="min-h-0 min-w-0 overflow-hidden">
        <div className="flex h-full min-h-0 min-w-0">{children}</div>
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}
