import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuLabel,
  ContextMenuTrigger
} from '@renderer/components/ui/context-menu'
import { WestInstallDialog } from '@renderer/features/west/WestInstallDialog'
import { useClients } from '@renderer/hooks/use-clients'
import { useWorkspaceHref } from '@renderer/hooks/use-workspaces'
import { toastError } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import { useSessionsStore, WORKSPACE_TAB_ID } from '@renderer/stores/sessions-store'
import { useUiStore } from '@renderer/stores/ui-store'
import northIcon from '@resources/icon.png'
import type { WestOffer } from '@shared/ipc'
import { CodeXml, Settings } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router-dom'
import { CLIENTS_ROUTE, OPTIONAL_ROUTES, type RailRoute } from './nav-items'

const SETTINGS: RailRoute = {
  to: '/settings',
  labelKey: 'rail.settings',
  icon: Settings,
  match: /\/settings(\/|$)/
}

const ITEM =
  'flex w-[60px] flex-col items-center gap-1 rounded-lg py-2 text-[10px] leading-none transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring'
const IDLE = 'text-muted hover:bg-surface-elevated/50 hover:text-foreground'

function WestButton(): React.JSX.Element {
  const { t } = useTranslation()
  const [offer, setOffer] = useState<WestOffer | null>(null)
  const [busy, setBusy] = useState(false)
  const open = async (): Promise<void> => {
    setBusy(true)
    try {
      setOffer(await window.north.openWest())
    } catch (error) {
      toastError(error)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button
        type="button"
        title={t('rail.westHint')}
        data-testid="rail-west"
        disabled={busy}
        onClick={() => void open()}
        className={cn(ITEM, IDLE)}
      >
        <CodeXml className="size-[19px] shrink-0" />
        <span className="max-w-full truncate px-0.5">{t('rail.west')}</span>
      </button>
      {offer ? <WestInstallDialog offer={offer} onClose={() => setOffer(null)} /> : null}
    </>
  )
}

function RailLink({ route }: { route: RailRoute }): React.JSX.Element {
  const { t } = useTranslation()
  const href = useWorkspaceHref()
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  const onWorkspace = useSessionsStore((s) => s.activeTabId === WORKSPACE_TAB_ID)
  const lastClientId = useUiStore((s) => s.lastClientId)
  const { data: clients = [] } = useClients()
  const { pathname } = useLocation()
  const active = onWorkspace && route.match.test(pathname)
  const Icon = route.icon
  const label = t(route.labelKey)
  // Clientes goes back to the client opened last, else the first one.
  const clientId =
    route === CLIENTS_ROUTE
      ? (clients.find((client) => client.id === lastClientId) ?? clients[0])?.id
      : undefined
  const to = clientId ? `/clients/${clientId}` : route.to
  return (
    <Link
      to={href(to)}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-testid={`rail-${route.to.slice(1)}`}
      onClick={() => setActiveTab(WORKSPACE_TAB_ID)}
      className={cn(
        ITEM,
        active
          ? 'bg-surface-elevated text-foreground shadow-[inset_2px_0_0_var(--color-accent)]'
          : IDLE
      )}
    >
      <Icon className="size-[19px] shrink-0" />
      <span className="max-w-full truncate px-0.5">{label}</span>
    </Link>
  )
}

/** App sections (design board "Barra lateral"). Right-click picks which ones show. */
export function NavRail(): React.JSX.Element {
  const { t } = useTranslation()
  const href = useWorkspaceHref()
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  const hidden = useUiStore((s) => s.hiddenNavItems)
  const setNavItemVisible = useUiStore((s) => s.setNavItemVisible)
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <nav
          aria-label={t('rail.label')}
          className="flex h-full w-[72px] shrink-0 flex-col items-center gap-1 overflow-y-auto border-r border-border bg-deep py-3 [scrollbar-width:none]"
        >
          <Link
            to={href('/dashboard')}
            aria-label={t('rail.home')}
            title={t('rail.home')}
            data-testid="rail-dashboard"
            onClick={() => setActiveTab(WORKSPACE_TAB_ID)}
            className="mb-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <img src={northIcon} alt="" className="size-8 rounded-lg" />
          </Link>
          <RailLink route={CLIENTS_ROUTE} />
          {OPTIONAL_ROUTES.filter((route) => !hidden.includes(route.id)).map((route) =>
            route.id === 'west' ? (
              <WestButton key={route.id} />
            ) : (
              <RailLink key={route.id} route={route} />
            )
          )}
          <div className="flex-1" />
          <RailLink route={SETTINGS} />
        </nav>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuLabel>{t('rail.showInMenu')}</ContextMenuLabel>
        {OPTIONAL_ROUTES.map((route) => (
          <ContextMenuCheckboxItem
            key={route.id}
            checked={!hidden.includes(route.id)}
            onCheckedChange={(checked) => setNavItemVisible(route.id, checked === true)}
            onSelect={(event) => event.preventDefault()}
            data-testid={`rail-toggle-${route.id}`}
          >
            <route.icon className="size-4 text-muted" />
            {t(route.labelKey)}
          </ContextMenuCheckboxItem>
        ))}
      </ContextMenuContent>
    </ContextMenu>
  )
}
