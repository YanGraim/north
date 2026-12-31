import { Button } from '@renderer/components/ui/button'
import { VpnTitlebarIndicator } from '@renderer/features/vpns/VpnTitlebarIndicator'
import { useAppVersion } from '@renderer/hooks/use-app-version'
import { useWindowState } from '@renderer/hooks/use-window-state'
import { isApplePlatform } from '@renderer/lib/platform'
import {
  titlebarContentStyle,
  titlebarHeaderClass,
  titlebarInnerClass
} from '@renderer/lib/titlebar-layout'
import { cn } from '@renderer/lib/utils'
import { useSessionsStore, WORKSPACE_TAB_ID } from '@renderer/stores/sessions-store'
import { useUiStore } from '@renderer/stores/ui-store'
import { PanelLeft } from 'lucide-react'

export function Titlebar(): React.JSX.Element {
  const { data: version, isLoading } = useAppVersion()
  const toggleSidebar = useUiStore((s) => s.toggleSidebar)
  const sessionPanelOpen = useUiStore((s) => s.sessionPanelOpen)
  const setSessionPanelOpen = useUiStore((s) => s.setSessionPanelOpen)
  const onWorkspace = useSessionsStore((s) => s.activeTabId === WORKSPACE_TAB_ID)
  const isMac = isApplePlatform()
  const customControls = useWindowState()?.customControls ?? false

  return (
    <header
      className={cn(
        'titlebar flex h-11 shrink-0 items-center border-b border-border bg-deep',
        titlebarHeaderClass(isMac)
      )}
    >
      <div
        className={cn('flex items-center justify-between', titlebarInnerClass(isMac))}
        style={titlebarContentStyle(customControls)}
      >
        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            className="no-drag"
            onClick={() => (onWorkspace ? toggleSidebar() : setSessionPanelOpen(!sessionPanelOpen))}
            aria-label="Alternar painel de clientes"
          >
            <PanelLeft className="size-4" />
          </Button>
        </div>
        <div className="flex items-center gap-3">
          <VpnTitlebarIndicator />
          <span className="font-mono text-[11px] text-faint">
            {isLoading ? '…' : `v${version ?? '—'}`}
          </span>
        </div>
      </div>
    </header>
  )
}
