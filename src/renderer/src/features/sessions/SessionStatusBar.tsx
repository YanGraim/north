import { elapsed } from '@renderer/lib/relative-time'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

type SessionStatusBarProps = {
  cwd?: string | null
  kind: string
  size: { cols: number; rows: number } | null
  connectedAt?: string | null
}

/** Thin line under a terminal: folder, protocol, size and uptime. */
export function SessionStatusBar({
  cwd,
  kind,
  size,
  connectedAt
}: SessionStatusBarProps): React.JSX.Element {
  const { t } = useTranslation()
  const [, tick] = useState(0)

  useEffect(() => {
    const timer = window.setInterval(() => tick((n) => n + 1), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <div
      data-testid="session-status-bar"
      className="flex h-7 shrink-0 items-center gap-3.5 border-t border-border px-3.5 font-mono text-[11px] text-faint"
    >
      {cwd ? <span className="min-w-0 truncate">{cwd}</span> : null}
      <span className="shrink-0">{kind}</span>
      {size ? (
        <span className="shrink-0 tabular-nums">
          {size.cols}×{size.rows}
        </span>
      ) : null}
      {connectedAt ? (
        <span
          className="ml-auto inline-flex shrink-0 items-center gap-1.5 text-emerald-500"
          title={t('sessions.connectedFor')}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {elapsed(connectedAt)}
        </span>
      ) : null}
    </div>
  )
}
