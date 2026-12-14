import { Badge } from '@renderer/components/ui/badge'
import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { toastSuccess } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import type { ApiSendResult } from '@shared/protocols'
import { ChevronDown, ChevronUp, Copy, Loader2, Search, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { findMatches, stepMatchIndex, type TextMatch } from './find-in-text'
import { JsonEditor, type JsonEditorHandle } from './JsonEditor'

type ResponseViewerProps = {
  response: ApiSendResult | null
  error: string | null
  sending: boolean
}

function prettyJson(raw: string): string | null {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return null
  }
}

function formatElapsed(ms: number): string {
  if (ms < 1000) return `${Math.max(0, Math.round(ms))} ms`
  return `${(ms / 1000).toFixed(1)} s`
}

const KNOWN_ERROR_KINDS = ['invalid-url', 'dns', 'tls', 'timeout', 'network', 'aborted'] as const

function statusVariant(status: number | null): 'default' | 'secondary' | 'outline' {
  if (status == null) return 'outline'
  if (status >= 200 && status < 300) return 'default'
  if (status >= 400) return 'secondary'
  return 'outline'
}

export function ResponseViewer({
  response,
  error,
  sending
}: ResponseViewerProps): React.JSX.Element {
  const { t } = useTranslation()
  const [pretty, setPretty] = useState(true)
  const [findOpen, setFindOpen] = useState(false)
  const [findQuery, setFindQuery] = useState('')
  const [errorOpen, setErrorOpen] = useState(true)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [matches, setMatches] = useState<TextMatch[]>([])
  const [activeMatch, setActiveMatch] = useState(-1)
  const editorRef = useRef<JsonEditorHandle>(null)

  useEffect(() => {
    if (!sending) {
      setElapsedMs(0)
      return
    }
    const started = Date.now()
    setElapsedMs(0)
    const timer = window.setInterval(() => {
      setElapsedMs(Date.now() - started)
    }, 100)
    return () => window.clearInterval(timer)
  }, [sending])

  const errorKind = response?.errorKind
  const displayError =
    errorKind && (KNOWN_ERROR_KINDS as readonly string[]).includes(errorKind)
      ? t(`api.errors.${errorKind}`)
      : (error ?? response?.errorMessage ?? null)

  const prettyBody = useMemo(() => (response ? prettyJson(response.bodyText) : null), [response])
  const canPretty = prettyBody !== null
  const body = useMemo(() => {
    if (!response) return ''
    if (!pretty || !canPretty) return response.bodyText
    return prettyBody ?? response.bodyText
  }, [pretty, canPretty, prettyBody, response])

  function copyBody(): void {
    if (!response) return
    void navigator.clipboard.writeText(body).then(() => toastSuccess(t('api.studio.copied')))
  }

  // Recompute matches (and highlight the first one) whenever the query or the body text changes.
  useEffect(() => {
    if (!findOpen) return
    const next = findMatches(body, findQuery)
    const nextActive = next.length > 0 ? 0 : -1
    setMatches(next)
    setActiveMatch(nextActive)
    editorRef.current?.highlightMatches(next, nextActive)
  }, [findOpen, findQuery, body])

  useEffect(() => {
    if (findOpen) return
    editorRef.current?.clearMatches()
    setMatches([])
    setActiveMatch(-1)
  }, [findOpen])

  function runFind(direction: 'next' | 'prev'): void {
    if (matches.length === 0) return
    const next = stepMatchIndex(matches.length, activeMatch, direction)
    setActiveMatch(next)
    editorRef.current?.highlightMatches(matches, next)
  }

  if (!response && !error && !sending) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-muted">
        {t('api.studio.emptyResponse')}
      </div>
    )
  }

  return (
    <div className="relative flex h-full min-h-0 flex-col">
      {sending ? (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-1.5 bg-background/70">
          <Loader2 className="size-5 animate-spin text-muted" />
          <p className="text-xs text-muted">{t('api.studio.sending')}</p>
          <p className="font-mono text-[11px] text-muted">{formatElapsed(elapsedMs)}</p>
        </div>
      ) : null}
      <div className={cn('flex h-full min-h-0 flex-col', sending && 'opacity-40')}>
        {response ? (
          <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 py-1.5">
            <Badge variant={statusVariant(response.status)} data-testid="api-status">
              {response.status ?? '—'} {response.statusText}
            </Badge>
            <span
              className="text-[11px] text-muted"
              data-testid="api-timings"
              title={
                response.timings
                  ? t('api.studio.timings', {
                      wait: Math.round(response.timings.waitMs),
                      download: Math.round(response.timings.downloadMs)
                    })
                  : undefined
              }
            >
              {Math.round(response.durationMs)} ms · {response.sizeBytes} B
              {response.truncated ? ` · ${t('api.studio.truncated')}` : ''}
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                data-testid="api-save-example"
                disabled={!response.bodyText}
                onClick={() => {
                  const json = prettyJson(response.bodyText)
                  const blob = new Blob([json ?? response.bodyText], {
                    type: json ? 'application/json' : 'text/plain'
                  })
                  const url = URL.createObjectURL(blob)
                  const a = document.createElement('a')
                  a.href = url
                  a.download = `resposta-${response.status ?? 'erro'}.${json ? 'json' : 'txt'}`
                  a.click()
                  URL.revokeObjectURL(url)
                }}
              >
                {t('api.studio.saveExample')}
              </Button>
              {!canPretty ? (
                <span
                  className="text-[11px] text-muted"
                  title={
                    response.truncated
                      ? t('api.studio.prettyUnavailableTruncated')
                      : t('api.studio.prettyUnavailable')
                  }
                >
                  {response.truncated ? t('api.studio.truncated') : t('api.studio.notJson')}
                </span>
              ) : null}
              <div className="flex items-center gap-0.5 rounded-md bg-surface p-0.5">
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className={cn(
                    '',
                    pretty
                      ? 'bg-surface-elevated text-foreground'
                      : 'text-muted hover:text-foreground'
                  )}
                  aria-pressed={pretty}
                  onClick={() => setPretty(true)}
                >
                  {t('api.studio.pretty')}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className={cn(
                    '',
                    !pretty
                      ? 'bg-surface-elevated text-foreground'
                      : 'text-muted hover:text-foreground'
                  )}
                  aria-pressed={!pretty}
                  onClick={() => setPretty(false)}
                >
                  {t('api.studio.raw')}
                </Button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('api.studio.find')}
                onClick={() => setFindOpen(true)}
              >
                <Search className="size-3.5" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-xs"
                aria-label={t('api.studio.copy')}
                onClick={copyBody}
              >
                <Copy className="size-3.5" />
              </Button>
            </div>
          </div>
        ) : null}

        {displayError ? (
          <div className="shrink-0 border-b border-border px-2 py-1.5">
            <button
              type="button"
              className="flex w-full items-center gap-1 text-left text-xs text-red-400 hover:text-red-300"
              onClick={() => setErrorOpen((open) => !open)}
            >
              {errorOpen ? <ChevronDown className="size-3" /> : <ChevronUp className="size-3" />}
              {t('api.errors.title')}
            </button>
            {errorOpen ? <p className="mt-1 text-xs text-muted">{displayError}</p> : null}
          </div>
        ) : null}

        {response ? (
          <div className="min-h-0 flex-1">
            <JsonEditor ref={editorRef} value={body} readOnly fold json={canPretty} />
          </div>
        ) : null}

        {findOpen ? (
          <search
            className={cn(
              'absolute top-10 right-2 z-20 flex items-center gap-1 rounded-md border border-border bg-surface-elevated p-1 shadow-md'
            )}
          >
            <Input
              value={findQuery}
              onChange={(event) => setFindQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  runFind(event.shiftKey ? 'prev' : 'next')
                }
                if (event.key === 'Escape') setFindOpen(false)
              }}
              placeholder={t('api.studio.find')}
              className="h-7 w-40 text-xs"
              autoFocus
            />
            <span className="w-12 shrink-0 text-center font-mono text-[11px] text-muted">
              {findQuery.trim()
                ? matches.length > 0
                  ? t('api.studio.findMatches', { current: activeMatch + 1, total: matches.length })
                  : t('api.studio.findNoMatches')
                : ''}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={matches.length === 0}
              aria-label={t('api.studio.findPrevious')}
              onClick={() => runFind('prev')}
            >
              <ChevronUp className="size-3.5" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              disabled={matches.length === 0}
              aria-label={t('api.studio.findNext')}
              onClick={() => runFind('next')}
            >
              <ChevronDown className="size-3.5" />
            </Button>
            <Button type="button" variant="ghost" size="icon-xs" onClick={() => setFindOpen(false)}>
              <X className="size-3.5" />
            </Button>
          </search>
        ) : null}
      </div>
    </div>
  )
}
