import { StatusPill } from '@renderer/components/StatusPill'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { copyToClipboard } from '@renderer/lib/clipboard'
import { toastError } from '@renderer/lib/toast'
import { useTunnelsStore } from '@renderer/stores/tunnels-store'
import type { TunnelState } from '@shared/types'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowRight, Cable, Copy, Play, Square, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ServerCard } from './ServerOverview'

const KEY = ['tunnels'] as const

function useTunnels(): TunnelState[] {
  const queryClient = useQueryClient()
  const { data = [] } = useQuery({ queryKey: KEY, queryFn: () => window.north.tunnels.list() })
  useEffect(
    () =>
      window.north.tunnels.onChanged(() => void queryClient.invalidateQueries({ queryKey: KEY })),
    [queryClient]
  )
  return data
}

/** Local port forwards through this server: 127.0.0.1:local → host:port seen by the server. */
export function TunnelsTab({ connectionId }: { connectionId: string }): React.JSX.Element {
  const { t } = useTranslation()
  const all = useTunnelsStore((s) => s.definitions)
  const add = useTunnelsStore((s) => s.add)
  const remove = useTunnelsStore((s) => s.remove)
  const definitions = all.filter((d) => d.connectionId === connectionId)
  const running = useTunnels()
  const [busy, setBusy] = useState<string | null>(null)
  const [form, setForm] = useState({
    name: '',
    localPort: '',
    remoteHost: '127.0.0.1',
    remotePort: ''
  })

  const local = Number(form.localPort)
  const remote = Number(form.remotePort)
  const valid =
    Number.isInteger(local) &&
    local >= 1024 &&
    local <= 65535 &&
    Number.isInteger(remote) &&
    remote >= 1 &&
    remote <= 65535 &&
    /^\S{1,253}$/.test(form.remoteHost)

  async function start(def: (typeof definitions)[number]): Promise<void> {
    setBusy(def.id)
    try {
      await window.north.tunnels.start({
        connectionId,
        localPort: def.localPort,
        remoteHost: def.remoteHost,
        remotePort: def.remotePort
      })
    } catch (error) {
      const code = error instanceof Error ? (error.message.match(/[A-Z_]{4,}/)?.[0] ?? '') : ''
      toastError(
        t(`server.tunnels.errors.${code || 'SSH_FAILED'}`, {
          defaultValue: t('server.tunnels.errors.SSH_FAILED')
        })
      )
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <ServerCard title={t('server.tunnels.title')}>
        <p className="-mt-1 mb-3 text-[13px] text-muted">{t('server.tunnels.description')}</p>
        {definitions.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border py-8 text-center">
            <Cable className="size-5 text-faint" />
            <p className="text-[13px] text-muted">{t('server.tunnels.empty')}</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {definitions.map((def) => {
              const live = running.find(
                (r) => r.connectionId === connectionId && r.localPort === def.localPort
              )
              const open = live?.status === 'open'
              return (
                <li
                  key={def.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3"
                  data-testid="tunnel-row"
                >
                  <div className="min-w-40 flex-1">
                    <p className="text-[13px] font-medium text-foreground">
                      {def.name || `:${def.localPort}`}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[12px] text-muted">
                      127.0.0.1:{def.localPort}
                      <ArrowRight className="size-3 text-faint" />
                      {def.remoteHost}:{def.remotePort}
                    </p>
                  </div>
                  <StatusPill tone={open ? 'success' : live ? 'warning' : 'neutral'}>
                    {open
                      ? t('server.tunnels.open', { count: live.connections })
                      : live
                        ? t('server.tunnels.starting')
                        : t('server.tunnels.stopped')}
                  </StatusPill>
                  <div className="flex items-center gap-1">
                    {open ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={t('server.tunnels.copy')}
                        onClick={() =>
                          void copyToClipboard(
                            `127.0.0.1:${def.localPort}`,
                            t('server.tunnels.copy')
                          )
                        }
                      >
                        <Copy />
                      </Button>
                    ) : null}
                    {live ? (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => void window.north.tunnels.stop(live.id)}
                      >
                        <Square />
                        {t('server.tunnels.stop')}
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        disabled={busy === def.id}
                        onClick={() => void start(def)}
                        data-testid="tunnel-start"
                      >
                        <Play />
                        {t('server.tunnels.start')}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-muted hover:text-destructive"
                      aria-label={t('common.delete')}
                      disabled={Boolean(live)}
                      onClick={() => remove(def.id)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </ServerCard>

      <ServerCard title={t('server.tunnels.new')}>
        <form
          className="grid gap-3 sm:grid-cols-[1fr_8rem_1fr_7rem_auto] sm:items-end"
          onSubmit={(event) => {
            event.preventDefault()
            if (!valid) return
            add({
              connectionId,
              name: form.name.trim(),
              localPort: local,
              remoteHost: form.remoteHost.trim(),
              remotePort: remote
            })
            setForm({ name: '', localPort: '', remoteHost: '127.0.0.1', remotePort: '' })
          }}
        >
          <Field label={t('server.tunnels.name')}>
            <Input
              placeholder="Postgres"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label={t('server.tunnels.localPort')}>
            <Input
              inputMode="numeric"
              placeholder="15432"
              value={form.localPort}
              onChange={(e) => setForm({ ...form, localPort: e.target.value })}
              data-testid="tunnel-local-port"
            />
          </Field>
          <Field label={t('server.tunnels.remoteHost')}>
            <Input
              value={form.remoteHost}
              onChange={(e) => setForm({ ...form, remoteHost: e.target.value })}
            />
          </Field>
          <Field label={t('server.tunnels.remotePort')}>
            <Input
              inputMode="numeric"
              placeholder="5432"
              value={form.remotePort}
              onChange={(e) => setForm({ ...form, remotePort: e.target.value })}
              data-testid="tunnel-remote-port"
            />
          </Field>
          <Button type="submit" disabled={!valid} data-testid="tunnel-add">
            {t('server.tunnels.add')}
          </Button>
        </form>
        <p className="mt-3 text-xs text-faint">{t('server.tunnels.loopbackHint')}</p>
      </ServerCard>
    </div>
  )
}

function Field({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: the input is the child
    <label className="flex flex-col gap-1.5 text-xs text-muted">
      {label}
      {children}
    </label>
  )
}
