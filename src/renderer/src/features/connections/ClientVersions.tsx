import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Label } from '@renderer/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { toast } from '@renderer/components/ui/sonner'
import {
  useAddAppVersion,
  useAppVersions,
  useRefreshAppVersions,
  useRemoveAppVersion
} from '@renderer/hooks/use-app-versions'
import { relativeTime } from '@renderer/lib/relative-time'
import { cn } from '@renderer/lib/utils'
import type { AppVersion, Connection } from '@shared/types'
import { GitBranch, RefreshCw, Tag, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

const message = (e: unknown): string => (e instanceof Error ? e.message : String(e))

/**
 * Which tag each of the client's servers runs (REC-029): read over SSH when
 * someone connects, after a pipeline deploys, or on Refresh. In an
 * organization the last reading is shared with the team.
 */
export function ClientVersions({
  connections,
  canEdit
}: {
  connections: Connection[]
  canEdit: boolean
}): React.JSX.Element | null {
  const { t, i18n } = useTranslation()
  const ssh = useMemo(() => connections.filter((c) => c.protocol === 'ssh'), [connections])
  const ids = useMemo(() => new Set(ssh.map((c) => c.id)), [ssh])
  const { data: all = [] } = useAppVersions()
  const versions = all.filter((v) => ids.has(v.connectionId))
  const refresh = useRefreshAppVersions()
  const remove = useRemoveAppVersion()
  const [adding, setAdding] = useState(false)

  if (ssh.length === 0 || (versions.length === 0 && !canEdit)) return null

  const byConnection = new Map<string, AppVersion[]>()
  for (const v of versions) {
    byConnection.set(v.connectionId, [...(byConnection.get(v.connectionId) ?? []), v])
  }
  const refreshing = refresh.isPending ? refresh.variables : null

  return (
    <section
      className="rounded-xl border border-border bg-surface p-4"
      data-testid="client-versions"
    >
      <h2 className="mb-2 flex items-center text-[13px] font-semibold text-muted">
        <span className="flex-1">{t('appVersions.title')}</span>
        {canEdit && !adding ? (
          <button
            type="button"
            className="text-[12px] font-normal text-link hover:underline"
            onClick={() => setAdding(true)}
            data-testid="client-versions-add"
          >
            {t('appVersions.add')}
          </button>
        ) : null}
      </h2>
      {versions.length === 0 && !adding ? (
        <p className="text-[12px] leading-relaxed text-faint">{t('appVersions.empty')}</p>
      ) : null}
      {ssh
        .filter((c) => byConnection.has(c.id))
        .map((c) => (
          <div key={c.id} className="border-b border-line py-2 last:border-b-0">
            <div className="mb-1 flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{c.name}</span>
              <button
                type="button"
                title={t('appVersions.refresh')}
                aria-label={t('appVersions.refresh')}
                disabled={refreshing === c.id}
                onClick={() => refresh.mutate(c.id, { onError: (e) => toast.error(message(e)) })}
                className="rounded p-0.5 text-faint hover:text-foreground disabled:opacity-60"
                data-testid={`client-versions-refresh-${c.id}`}
              >
                <RefreshCw className={cn('size-3.5', refreshing === c.id && 'animate-spin')} />
              </button>
            </div>
            {(byConnection.get(c.id) ?? []).map((v) => (
              <div key={v.id} className="group flex items-start gap-2 py-1 text-[13px]">
                <span className="max-w-20 shrink-0 truncate font-medium text-foreground">
                  {v.label}
                </span>
                <div className="min-w-0 flex-1">
                  <VersionValue version={v} />
                  <div className="truncate text-[11px] text-faint" title={v.path}>
                    {v.checkedAt
                      ? t('appVersions.seen', {
                          when: relativeTime(v.checkedAt, i18n.language),
                          who: v.checkedBy ?? '—'
                        })
                      : t('appVersions.never')}
                  </div>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    aria-label={t('appVersions.remove')}
                    title={t('appVersions.remove')}
                    onClick={() => remove.mutate(v.id)}
                    className="invisible rounded p-0.5 text-faint group-hover:visible hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        ))}
      {adding ? <AddVersion connections={ssh} onDone={() => setAdding(false)} /> : null}
    </section>
  )
}

function VersionValue({ version: v }: { version: AppVersion }): React.JSX.Element {
  const { t } = useTranslation()
  if (v.error) return <div className="text-[12px] text-red-400">{v.error}</div>
  if (!v.sha) return <div className="text-[12px] text-faint">—</div>
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 font-mono text-[12px]">
      {v.ref ? (
        <>
          <Tag className="size-3 shrink-0 text-emerald-400" />
          <span className="break-all text-foreground" data-testid="app-version-ref">
            {v.ref}
          </span>
        </>
      ) : (
        <>
          <GitBranch className="size-3 shrink-0 text-faint" />
          <span className="break-all text-foreground">{v.branch ?? t('appVersions.detached')}</span>
        </>
      )}
      <span className="shrink-0 text-faint">{v.sha}</span>
    </div>
  )
}

function AddVersion({
  connections,
  onDone
}: {
  connections: Connection[]
  onDone: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const add = useAddAppVersion()
  const refresh = useRefreshAppVersions()
  const [connectionId, setConnectionId] = useState(connections[0]?.id ?? '')
  const [label, setLabel] = useState('')
  const [path, setPath] = useState('')
  const valid = connectionId && label.trim() && /^[/~]/.test(path.trim())
  return (
    <form
      className="mt-2 flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valid) return
        add.mutate(
          { connectionId, label: label.trim(), path: path.trim() },
          {
            onSuccess: () => {
              onDone()
              refresh.mutate(connectionId, { onError: (err) => toast.error(message(err)) })
            },
            onError: (err) => toast.error(message(err))
          }
        )
      }}
    >
      <div className="flex flex-col gap-1">
        <Label htmlFor="app-version-connection" className="text-xs">
          {t('appVersions.connection')}
        </Label>
        <Select value={connectionId} onValueChange={setConnectionId}>
          <SelectTrigger id="app-version-connection" className="h-8 text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {connections.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="app-version-label" className="text-xs">
          {t('appVersions.label')}
        </Label>
        <Input
          id="app-version-label"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="API"
          className="h-8 text-xs"
          data-testid="app-version-label"
        />
      </div>
      <div className="flex flex-col gap-1">
        <Label htmlFor="app-version-path" className="text-xs">
          {t('appVersions.path')}
        </Label>
        <Input
          id="app-version-path"
          value={path}
          onChange={(e) => setPath(e.target.value)}
          placeholder="/var/www/html/wms-api"
          className="h-8 font-mono text-xs"
          data-testid="app-version-path"
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={onDone}>
          {t('common.cancel')}
        </Button>
        <Button type="submit" size="sm" disabled={!valid || add.isPending}>
          {t('appVersions.save')}
        </Button>
      </div>
    </form>
  )
}
