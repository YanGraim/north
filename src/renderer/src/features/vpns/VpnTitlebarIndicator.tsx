import { Button, buttonVariants } from '@renderer/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@renderer/components/ui/popover'
import { Switch } from '@renderer/components/ui/switch'
import { WorkspaceLink } from '@renderer/components/WorkspaceLink'
import { useClients } from '@renderer/hooks/use-clients'
import { useDisconnectVpn, useVpnProfiles, useVpnStates } from '@renderer/hooks/use-vpn'
import { formatRelativeDate } from '@renderer/lib/connection-ui'
import { cn } from '@renderer/lib/utils'
import { summarizeVpns } from '@renderer/lib/vpn-ui'
import { useVpnDialogsStore } from '@renderer/stores/vpn-dialogs-store'
import { Plus, Settings2, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useVpnConnect } from './use-vpn-connect'
import { toneOf, VpnDot, VpnStatusLabel } from './VpnStatus'

/** Titlebar pill + popover with a switch per VPN — the in-app replacement for the FortiClient tray icon. */
export function VpnTitlebarIndicator(): React.JSX.Element {
  const { t } = useTranslation()
  const { data: profiles = [] } = useVpnProfiles()
  const { data: states = [] } = useVpnStates()
  const { connect } = useVpnConnect()
  const disconnect = useDisconnectVpn()
  const [open, setOpen] = useState(false)
  const { data: clients = [] } = useClients()
  const openWizard = useVpnDialogsStore((s) => s.openWizard)
  const activeCount = states.filter((s) => s.status === 'connected').length
  const groups = useMemo(() => {
    const clientName = new Map(clients.map((c) => [c.id, c.name]))
    const isOn = (id: string): number =>
      states.some((s) => s.profileId === id && s.status !== 'disconnected') ? 0 : 1
    const byClient = new Map<string, typeof profiles>()
    for (const p of [...profiles].sort(
      (a, b) => isOn(a.id) - isOn(b.id) || a.name.localeCompare(b.name)
    )) {
      const key = p.clientId ?? ''
      byClient.set(key, [...(byClient.get(key) ?? []), p])
    }
    return [...byClient.entries()]
      .map(([key, items]) => ({ key, label: clientName.get(key) ?? t('vpn.noClient'), items }))
      .sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : a.label.localeCompare(b.label)))
  }, [profiles, states, clients, t])

  const names = useMemo(() => new Map(profiles.map((p) => [p.id, p.name])), [profiles])
  const summary = summarizeVpns(states, names)
  const label =
    summary.label ??
    (summary.count > 1
      ? t('vpn.indicator.many', { count: summary.count })
      : t('vpn.indicator.none'))

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`${t('vpn.indicator.aria')}: ${label}`}
          data-testid="vpn-indicator"
          data-tone={summary.tone}
          className={cn(
            'no-drag inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs transition-colors',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
            summary.tone === 'idle'
              ? 'border-border text-muted hover:text-foreground'
              : 'border-border bg-surface-elevated/60 text-foreground'
          )}
        >
          {summary.tone === 'idle' ? (
            <ShieldCheck className="size-3.5" aria-hidden />
          ) : (
            <VpnDot tone={summary.tone} />
          )}
          <span className="max-w-32 truncate">{label}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-[22rem] overflow-hidden rounded-xl border-border-strong p-0"
        data-testid="vpn-popover"
      >
        <header className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <span
            className={cn(
              'flex size-8 items-center justify-center rounded-lg',
              activeCount > 0
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-surface-elevated text-muted'
            )}
          >
            <ShieldCheck className="size-4" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold text-foreground">{t('vpn.title')}</p>
            <p className="text-xs text-muted">
              {activeCount > 0
                ? t('vpn.indicator.activeOf', { count: activeCount, total: profiles.length })
                : t('vpn.indicator.noneActive', { total: profiles.length })}
            </p>
          </div>
        </header>
        {profiles.length === 0 ? (
          <p className="px-4 py-6 text-center text-xs text-muted">{t('vpn.indicator.empty')}</p>
        ) : (
          <div className="max-h-[22rem] overflow-auto p-1.5">
            {groups.map((group) => (
              <div key={group.key}>
                {groups.length > 1 ? (
                  <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-faint">
                    {group.label}
                  </p>
                ) : null}
                <ul>
                  {group.items.map((p) => {
                    const state = states.find((s) => s.profileId === p.id)
                    const status = state?.status ?? 'disconnected'
                    const on = ['connected', 'connecting', 'reconnecting'].includes(status)
                    const connected = status === 'connected'
                    const config = p.config as {
                      gateway?: string
                      remoteSummary?: { host: string }[]
                    }
                    const address = config.gateway ?? config.remoteSummary?.[0]?.host ?? ''
                    return (
                      <li
                        key={p.id}
                        className={cn(
                          'flex items-center gap-3 rounded-lg px-2.5 py-2 transition-colors',
                          connected ? 'bg-emerald-500/[0.07]' : 'hover:bg-surface-elevated'
                        )}
                        data-testid="vpn-popover-item"
                      >
                        <VpnDot tone={toneOf(status)} className="size-2.5" />
                        <div className="min-w-0 flex-1" aria-live="polite">
                          <p className="truncate text-[13px] font-medium text-foreground">
                            {p.name}
                          </p>
                          <p className="truncate text-[11px] text-muted">
                            {connected && state?.localIp ? (
                              <span className="text-emerald-400">
                                {state.localIp} · {formatRelativeDate(state.since)}
                              </span>
                            ) : status !== 'disconnected' ? (
                              <VpnStatusLabel state={state} />
                            ) : (
                              <span className="font-mono">{address}</span>
                            )}
                          </p>
                          {state?.detail ? (
                            <p className="mt-0.5 text-[11px] text-red-400">{state.detail}</p>
                          ) : null}
                        </div>
                        <Switch
                          checked={on}
                          aria-label={t('vpn.actions.toggle', { name: p.name })}
                          data-testid="vpn-popover-switch"
                          onCheckedChange={(checked) => {
                            if (checked) void connect(p.id)
                            else disconnect.mutate(p.id)
                          }}
                        />
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
        <footer className="flex items-center gap-1 border-t border-border px-2 py-2">
          <WorkspaceLink
            to="/vpns"
            onClick={() => setOpen(false)}
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'xs' }),
              'text-muted hover:text-foreground'
            )}
          >
            <Settings2 aria-hidden />
            {t('vpn.manage')}
          </WorkspaceLink>
          <Button
            variant="ghost"
            size="xs"
            className="ml-auto text-muted hover:text-foreground"
            onClick={() => {
              setOpen(false)
              openWizard()
            }}
          >
            <Plus aria-hidden />
            {t('vpn.new')}
          </Button>
        </footer>
      </PopoverContent>
    </Popover>
  )
}
