import { Button } from '@renderer/components/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger
} from '@renderer/components/ui/tooltip'
import { useWindowState } from '@renderer/hooks/use-window-state'
import { WINDOW_CONTROLS_WIDTH } from '@renderer/lib/titlebar-layout'
import { cn } from '@renderer/lib/utils'
import { Copy, Minus, Square, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/**
 * Minimize / maximize / close on Windows and Linux. Mounted once after the routes and above
 * dialogs, so the window can always be minimized or closed, like with system buttons.
 */
export function WindowControls(): React.JSX.Element | null {
  const { t } = useTranslation()
  const state = useWindowState()
  if (!state?.customControls) return null

  const actions = [
    { id: 'minimize', icon: Minus, run: () => window.north.window.minimize() },
    {
      id: state.maximized ? 'restore' : 'maximize',
      icon: state.maximized ? Copy : Square,
      run: () => window.north.window.toggleMaximize()
    },
    { id: 'close', icon: X, run: () => window.north.window.close() }
  ]

  return (
    <TooltipProvider>
      <div
        className="window-controls pointer-events-auto fixed top-0 right-0 z-[120] flex h-11 items-center justify-end gap-1 pr-2"
        style={{ width: WINDOW_CONTROLS_WIDTH }}
        data-testid="window-controls"
      >
        {actions.map(({ id, icon: Icon, run }) => (
          <Tooltip key={id === 'restore' ? 'maximize' : id}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                className={cn(
                  'text-muted hover:text-foreground',
                  // The hit area reaches the screen corner when maximized.
                  id === 'close' &&
                    'relative after:absolute after:-top-2 after:-right-2 after:bottom-0 after:left-0 hover:bg-red-600 hover:text-white'
                )}
                aria-label={t(`windowControls.${id}`)}
                data-testid={`window-${id}`}
                // An open dialog must neither close (outside click) nor lose focus.
                onPointerDown={(event) => event.stopPropagation()}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => void run()}
              >
                <Icon className={id === 'restore' ? '-scale-x-100' : undefined} />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="z-[120]">
              {t(`windowControls.${id}`)}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  )
}
