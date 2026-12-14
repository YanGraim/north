import { Button } from '@renderer/components/ui/button'
import type { ContainerErrorCode, ContainerSummary } from '@shared/types'
import { X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

const MAX_LINES = 5000

type Status = { kind: 'open' } | { kind: 'ended'; code: ContainerErrorCode | null }

export function ContainerLogsPanel({
  container,
  onClose
}: {
  container: ContainerSummary
  onClose: () => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [lines, setLines] = useState<string[]>([])
  const [status, setStatus] = useState<Status>({ kind: 'open' })
  const [follow, setFollow] = useState(true)
  const scroller = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    let close: (() => void) | null = null
    setLines([])
    setStatus({ kind: 'open' })
    void window.north.containers
      .openLogs(container.id, (message) => {
        if (cancelled) return
        if (message.type === 'lines') {
          setLines((prev) => {
            const next = prev.concat(message.lines)
            return next.length > MAX_LINES ? next.slice(next.length - MAX_LINES) : next
          })
        } else {
          setStatus({ kind: 'ended', code: message.code })
        }
      })
      .then((result) => {
        if (!result.ok) {
          if (!cancelled) setStatus({ kind: 'ended', code: result.code })
          return
        }
        if (cancelled) result.close()
        else close = result.close
      })
    return () => {
      cancelled = true
      close?.()
    }
  }, [container.id])

  useEffect(() => {
    if (follow && scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight
  })

  return (
    <aside
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-border bg-surface"
      data-testid="container-logs"
      aria-label={t('containers.logs.title', { name: container.name })}
    >
      <header className="flex items-center gap-2 border-b border-border px-4 py-2">
        <h2 className="min-w-0 flex-1 truncate text-sm font-medium">
          {t('containers.logs.title', { name: container.name })}
        </h2>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <input type="checkbox" checked={follow} onChange={(e) => setFollow(e.target.checked)} />
          {t('containers.logs.follow')}
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('containers.logs.close')}
          onClick={onClose}
          data-testid="container-logs-close"
        >
          <X className="size-4" />
        </Button>
      </header>
      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-auto px-4 py-2 font-mono text-xs leading-5 whitespace-pre-wrap break-all"
        onScroll={(e) => {
          const el = e.currentTarget
          setFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24)
        }}
        data-testid="container-logs-body"
      >
        {lines.length === 0 && status.kind === 'open' ? (
          <p className="text-muted">{t('containers.logs.waiting')}</p>
        ) : (
          lines.map((line, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: log lines are append-only
            <div key={index}>{line}</div>
          ))
        )}
        {status.kind === 'ended' ? (
          <p className="mt-2 text-muted" data-testid="container-logs-ended">
            {status.code ? t(`containers.error.${status.code}`) : t('containers.logs.ended')}
          </p>
        ) : null}
      </div>
    </aside>
  )
}
