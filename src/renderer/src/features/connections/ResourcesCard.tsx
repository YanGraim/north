import { Button } from '@renderer/components/ui/button'
import { toastError } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import type { ServerMetrics } from '@shared/types'
import { useMutation } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ServerCard } from './ServerOverview'

const GB = 1024 ** 3

function gb(bytes: number | null): string {
  if (bytes == null) return '—'
  const value = bytes / GB
  return `${value.toLocaleString(undefined, { maximumFractionDigits: value >= 100 ? 0 : 1, minimumFractionDigits: value >= 100 ? 0 : 1 })} GB`
}

function Bar({
  label,
  used,
  total
}: {
  label: string
  used: number | null
  total: number | null
}): React.JSX.Element {
  const pct = used != null && total ? Math.round((used / total) * 100) : null
  return (
    <div>
      <div className="flex items-baseline justify-between text-[13px]">
        <span className="text-muted">{label}</span>
        <span className="text-foreground tabular-nums">
          {gb(used)} <span className="text-faint">/ {gb(total)}</span>
          {pct != null ? <span className="ml-2 text-faint">{pct}%</span> : null}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-elevated">
        <div
          className={cn(
            'h-full rounded-full',
            pct == null
              ? 'w-0'
              : pct >= 90
                ? 'bg-red-400'
                : pct >= 75
                  ? 'bg-amber-400'
                  : 'bg-emerald-400'
          )}
          style={pct != null ? { width: `${pct}%` } : undefined}
        />
      </div>
    </div>
  )
}

/** Disk, memory and load of an SSH server, read on request. */
export function ResourcesCard({ connectionId }: { connectionId: string }): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const read = useMutation({
    mutationFn: (): Promise<ServerMetrics> =>
      window.north.connectionMonitors.readMetrics(connectionId),
    onError: (error) => toastError(error, t('server.resources.error'))
  })
  const m = read.data
  return (
    <ServerCard
      title={t('server.resources.title')}
      action={
        <Button
          type="button"
          variant="ghost"
          size="xs"
          disabled={read.isPending}
          onClick={() => read.mutate()}
          data-testid="server-resources-read"
        >
          <RefreshCw className={cn(read.isPending && 'animate-spin')} />
          {m ? t('server.resources.refresh') : t('server.resources.read')}
        </Button>
      }
    >
      {m ? (
        <div className="flex flex-col gap-3">
          <Bar label={t('server.resources.disk')} used={m.diskUsedBytes} total={m.diskTotalBytes} />
          <Bar label={t('server.resources.memory')} used={m.memUsedBytes} total={m.memTotalBytes} />
          <p className="flex justify-between text-[13px]">
            <span className="text-muted">{t('server.resources.load')}</span>
            <span className="text-foreground tabular-nums">
              {m.load1 ?? '—'}
              {m.cpus ? (
                <span className="text-faint">
                  {' '}
                  · {t('server.resources.cpus', { count: m.cpus })}
                </span>
              ) : null}
            </span>
          </p>
          <p className="text-[11px] text-faint">
            {t('server.resources.measuredAt', {
              time: new Date(m.measuredAt).toLocaleTimeString(i18n.language, {
                hour: '2-digit',
                minute: '2-digit'
              })
            })}
          </p>
        </div>
      ) : (
        <p className="text-[13px] text-muted">{t('server.resources.hint')}</p>
      )}
    </ServerCard>
  )
}
