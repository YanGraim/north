import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import { useWorkspaceHref } from '@renderer/hooks/use-workspaces'
import { toastError } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import {
  openLocalTerminalSession,
  useSessionsStore,
  WORKSPACE_TAB_ID
} from '@renderer/stores/sessions-store'
import {
  Bot,
  History,
  LayoutDashboard,
  type LucideIcon,
  Server,
  Settings,
  ShieldCheck,
  SquareTerminal,
  Star
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { NavLink, useLocation } from 'react-router-dom'

type RailRoute = { to: string; labelKey: string; icon: LucideIcon; end?: boolean; also?: RegExp }

const TOP: RailRoute[] = [
  { to: '/dashboard', labelKey: 'rail.home', icon: LayoutDashboard },
  {
    to: '/connections',
    labelKey: 'rail.connections',
    icon: Server,
    end: true,
    also: /\/(clients|tags)\//
  },
  { to: '/favorites', labelKey: 'rail.favorites', icon: Star },
  { to: '/vpns', labelKey: 'rail.vpns', icon: ShieldCheck },
  { to: '/agents', labelKey: 'rail.agents', icon: Bot },
  { to: '/history', labelKey: 'rail.history', icon: History }
]

const ITEM =
  'flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] leading-none transition-colors motion-safe:duration-150'

function RailLink({ route }: { route: RailRoute }): React.JSX.Element {
  const { t } = useTranslation()
  const href = useWorkspaceHref()
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  const activeTabId = useSessionsStore((s) => s.activeTabId)
  const onWorkspace = activeTabId === WORKSPACE_TAB_ID
  const { pathname } = useLocation()
  // Client and tag pages are filtered views of the inventory, so Connections stays lit.
  const inSection = Boolean(route.also?.test(pathname))
  const Icon = route.icon
  const label = t(route.labelKey)
  return (
    <NavLink
      to={href(route.to)}
      end={route.end}
      aria-label={label}
      data-testid={`rail-${route.to.slice(1)}`}
      onClick={() => setActiveTab(WORKSPACE_TAB_ID)}
      className={({ isActive }) =>
        cn(
          ITEM,
          (isActive || inSection) && onWorkspace
            ? 'bg-surface-elevated text-foreground shadow-[inset_2px_0_0_var(--color-accent)]'
            : 'text-muted hover:bg-surface-elevated/50 hover:text-foreground'
        )
      }
    >
      <Icon className="size-[18px] shrink-0" />
      <span className="max-w-full truncate px-0.5">{label}</span>
    </NavLink>
  )
}

/**
 * Fixed app-level navigation. Stays visible during sessions so switching
 * between sections never requires going back to the Panel tab first.
 */
export function NavRail(): React.JSX.Element {
  const { t } = useTranslation()
  const localLabel = t('rail.localTerminal')

  return (
    <nav
      aria-label={t('rail.label')}
      className="flex h-full w-16 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border bg-surface py-2 [scrollbar-width:none]"
    >
      {TOP.map((route) => (
        <RailLink key={route.to} route={route} />
      ))}
      <div className="my-1 h-px w-8 shrink-0 bg-border" aria-hidden />
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            aria-label={localLabel}
            data-testid="rail-local-terminal"
            onClick={() => {
              void openLocalTerminalSession().catch((error) => {
                toastError(error, t('rail.localTerminalError'))
              })
            }}
            className={cn(ITEM, 'text-muted hover:bg-surface-elevated/50 hover:text-foreground')}
          >
            <SquareTerminal className="size-[18px] shrink-0" />
            <span className="max-w-full truncate px-0.5">{t('rail.terminal')}</span>
          </button>
        </TooltipTrigger>
        <TooltipContent side="right">{localLabel}</TooltipContent>
      </Tooltip>
      <div className="flex-1" />
      <RailLink route={{ to: '/settings', labelKey: 'rail.settings', icon: Settings }} />
    </nav>
  )
}
