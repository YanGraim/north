import { EmptyState } from '@renderer/components/EmptyState'
import { PageHeader } from '@renderer/components/PageHeader'
import { Button } from '@renderer/components/ui/button'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { useClients } from '@renderer/hooks/use-clients'
import {
  useDisconnectVpn,
  useImportOvpn,
  useVpnHelperAction,
  useVpnHelperStatus,
  useVpnProfiles,
  useVpnStates
} from '@renderer/hooks/use-vpn'
import { toastError, toastSuccess } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import { vpnErrorFromUnknown } from '@renderer/lib/vpn-ui'
import { useVpnDialogsStore } from '@renderer/stores/vpn-dialogs-store'
import type { VpnProfile, VpnState } from '@shared/types'
import { Loader2, Plus, ShieldCheck } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { useVpnConnect } from './use-vpn-connect'
import { VpnDetails } from './VpnDetails'
import { toneOf, VpnDot } from './VpnStatus'
import { readOvpnFile } from './VpnWizardDialog'

export function VpnsPage(): React.JSX.Element {
  const { t } = useTranslation()
  const { data: profiles = [], isLoading } = useVpnProfiles()
  const { data: states = [] } = useVpnStates()
  const { data: clients = [] } = useClients()
  const [params, setParams] = useSearchParams()
  const openWizard = useVpnDialogsStore((s) => s.openWizard)
  const openSecrets = useVpnDialogsStore((s) => s.openSecrets)
  const importOvpn = useImportOvpn()
  const [dragging, setDragging] = useState(false)

  const selectedId = params.get('vpn')
  const selected = profiles.find((p) => p.id === selectedId) ?? null
  const select = (id: string): void => {
    const next = new URLSearchParams(params)
    next.set('vpn', id)
    setParams(next, { replace: true })
  }

  const groups = useMemo(() => {
    const clientName = new Map(clients.map((c) => [c.id, c.name]))
    const byClient = new Map<string, VpnProfile[]>()
    for (const p of profiles) {
      const key = p.clientId ?? ''
      byClient.set(key, [...(byClient.get(key) ?? []), p])
    }
    return [...byClient.entries()]
      .map(([key, items]) => ({ key, label: clientName.get(key) ?? t('vpn.noClient'), items }))
      .sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : a.label.localeCompare(b.label)))
  }, [profiles, clients, t])

  const onDrop = async (event: React.DragEvent): Promise<void> => {
    event.preventDefault()
    setDragging(false)
    const file = [...event.dataTransfer.files].find((f) => /\.(ovpn|conf)$/i.test(f.name))
    if (!file) return
    try {
      const { profile } = await importOvpn.mutateAsync(await readOvpnFile(file))
      toastSuccess(t('vpn.toast.imported'))
      select(profile.id)
      openSecrets(profile.id)
    } catch (error) {
      const parsed = vpnErrorFromUnknown(error)
      toastError(parsed ? new Error(parsed.message) : error, t('vpn.toast.importFailed'))
    }
  }

  return (
    <section
      className="relative flex h-full min-h-0 flex-col"
      aria-label={t('vpn.title')}
      data-testid="vpns-page"
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false)
      }}
      onDrop={(e) => void onDrop(e)}
    >
      <PageHeader
        title={t('vpn.title')}
        subtitle={t('vpn.subtitle')}
        actions={
          <Button size="sm" onClick={openWizard} data-testid="vpn-new">
            <Plus className="size-3.5" aria-hidden />
            {t('vpn.new')}
          </Button>
        }
      />

      {!isLoading && profiles.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title={t('vpn.empty.title')}
          description={t('vpn.empty.description')}
          actionLabel={t('vpn.new')}
          onAction={openWizard}
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          <ScrollArea className="w-[22rem] shrink-0 border-r border-border">
            <nav className="space-y-5 p-3" aria-label={t('vpn.title')}>
              {groups.map((group) => (
                <div key={group.key}>
                  <h2 className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted">
                    {group.label}
                  </h2>
                  <ul className="space-y-1">
                    {group.items.map((p) => (
                      <VpnRow
                        key={p.id}
                        profile={p}
                        state={states.find((s) => s.profileId === p.id)}
                        selected={p.id === selectedId}
                        onSelect={() => select(p.id)}
                      />
                    ))}
                  </ul>
                </div>
              ))}
            </nav>
            <VpnHelperCard />
          </ScrollArea>
          <div className="min-w-0 flex-1">
            {selected ? (
              <VpnDetails key={selected.id} profile={selected} />
            ) : (
              <EmptyState icon={ShieldCheck} title={t('vpn.select')} />
            )}
          </div>
        </div>
      )}

      {dragging ? (
        <div
          className="pointer-events-none absolute inset-2 flex items-center justify-center rounded-lg border-2 border-dashed border-accent bg-background/80 text-sm text-foreground"
          data-testid="vpn-drop-overlay"
        >
          {t('vpn.empty.drop')}
        </div>
      ) : null}
    </section>
  )
}

/** Passwordless connect: install/remove the VPN component. Hidden when the platform has none. */
function VpnHelperCard(): React.JSX.Element | null {
  const { t } = useTranslation()
  const { data: status } = useVpnHelperStatus()
  const action = useVpnHelperAction()
  if (!status || status === 'unsupported') return null
  const installed = status === 'installed'
  const tone = installed ? 'connected' : status === 'outdated' ? 'connecting' : 'error'
  const actionLabel = installed
    ? t('vpn.helper.remove')
    : status === 'outdated'
      ? t('vpn.helper.update')
      : t('vpn.helper.install')
  return (
    <div className="m-2 space-y-2 border-t border-border px-2 pt-3" data-testid="vpn-helper">
      <p
        className="flex items-center gap-1.5 text-xs font-medium text-foreground"
        data-testid="vpn-helper-state"
      >
        <VpnDot tone={tone} />
        {t(`vpn.helper.state.${status}`)}
      </p>
      <p className="text-xs text-muted">
        {installed ? t('vpn.helper.installed') : t(`vpn.helper.${status}`)}
      </p>
      <Button
        size="sm"
        variant={installed ? 'ghost' : 'outline'}
        disabled={action.isPending}
        onClick={() => action.mutate(installed ? 'uninstall' : 'install')}
        data-testid="vpn-helper-action"
      >
        {actionLabel}
      </Button>
    </div>
  )
}

/** Where the tunnel goes: the gateway, or the first OpenVPN remote. */
function vpnAddress(profile: VpnProfile): string | null {
  const config = profile.config as { gateway?: string; remoteSummary?: { host: string }[] }
  return config.gateway ?? config.remoteSummary?.[0]?.host ?? null
}

/** One VPN: status at a glance and a one-click Connect / Disconnect. */
function VpnRow({
  profile,
  state,
  selected,
  onSelect
}: {
  profile: VpnProfile
  state: VpnState | undefined
  selected: boolean
  onSelect: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const { connect } = useVpnConnect()
  const disconnect = useDisconnectVpn()
  const status = state?.status ?? 'disconnected'
  const tone = toneOf(status)
  const busy = tone === 'connecting'
  const on = status === 'connected'
  const detail =
    on && state?.localIp ? state.localIp : (vpnAddress(profile) ?? t(`vpn.kind.${profile.kind}`))
  return (
    <li
      className={cn(
        'group flex items-center gap-2 rounded-lg border px-2.5 py-2 transition-colors',
        selected
          ? 'border-border-strong bg-surface-elevated'
          : 'border-transparent hover:bg-surface-elevated/50',
        on && !selected && 'bg-emerald-500/5'
      )}
    >
      <button
        type="button"
        onClick={onSelect}
        data-testid="vpn-list-item"
        aria-current={selected ? 'true' : undefined}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none"
      >
        <VpnDot tone={tone} className="size-2.5" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium text-foreground">
            {profile.name}
          </span>
          <span
            className={cn(
              'block truncate text-[11px]',
              tone === 'connected' && 'text-emerald-400',
              tone === 'connecting' && 'text-amber-400',
              tone === 'error' && 'text-destructive',
              tone === 'idle' && 'text-muted'
            )}
          >
            {t(`vpn.status.${status}`, { attempt: state?.reconnectAttempt ?? 1 })}
            <span className="font-mono text-muted"> · {detail}</span>
          </span>
        </span>
      </button>
      <Button
        size="sm"
        variant={on ? 'outline' : 'secondary'}
        className="h-7 shrink-0 px-2.5 text-xs"
        disabled={busy}
        data-testid="vpn-row-toggle"
        onClick={() => (on ? disconnect.mutate(profile.id) : void connect(profile.id))}
      >
        {busy ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : null}
        {on ? t('vpn.actions.disconnect') : t('vpn.actions.connect')}
      </Button>
    </li>
  )
}
