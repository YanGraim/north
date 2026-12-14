import { Button } from '@renderer/components/ui/button'
import {
  type DatabaseExportContext,
  ExportResultDialog,
  type GridExportSnapshot
} from '@renderer/features/sessions/ExportResultDialog'
import { QueryResultGrid } from '@renderer/features/sessions/QueryResultGrid'
import { QueryResultRecordView } from '@renderer/features/sessions/QueryResultRecordView'
import {
  emptyGridDraft,
  type GridDraft,
  hasDirtyDraft,
  sumNumericCells
} from '@renderer/features/sessions/query-result-grid'
import { copyToClipboard } from '@renderer/lib/clipboard'
import { releaseStaleBodyPointerEvents } from '@renderer/lib/release-body-pointer-events'
import { isModPressed } from '@renderer/lib/shortcuts'
import { cn } from '@renderer/lib/utils'
import type { DatabaseCellValue, DatabaseQueryResult } from '@shared/protocols'
import { Copy, Download, LayoutList, Loader2, Save, Sigma, Table2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { StudioPane } from './studio-tabs'

export type ResultViewMode = 'grid' | 'record'

type QueryResultPaneProps = {
  visible?: boolean
  result: DatabaseQueryResult | null
  error: string | null
  pane: StudioPane
  running: boolean
  emptyHint: string
  onPaneChange: (pane: StudioPane) => void
  editable?: boolean
  canPersist?: boolean
  draft?: GridDraft
  onDraftChange?: (draft: GridDraft) => void
  pkColumns?: readonly string[]
  columnMeta?: Record<string, { maxLength: number | null; nullable: boolean }>
  rowActions?: boolean
  /** Table-tab browse: DBeaver-style count (200+) and infinite scroll. */
  browseMode?: boolean
  browseHasMore?: boolean
  browseCapReached?: boolean
  browseTotalCount?: number | null
  browseCountLoading?: boolean
  onFetchTotalCount?: () => void
  onNearEnd?: () => void
  canSave?: boolean
  saveDisabledReason?: string | null
  onSave?: () => void
  onDiscard?: () => void
  exportContext?: DatabaseExportContext
}

export function QueryResultPane({
  visible = true,
  result,
  error,
  pane,
  running,
  emptyHint,
  onPaneChange,
  editable = false,
  canPersist = false,
  draft,
  onDraftChange,
  pkColumns = [],
  columnMeta,
  rowActions = false,
  browseMode = false,
  browseHasMore = false,
  browseCapReached = false,
  browseTotalCount = null,
  browseCountLoading = false,
  onFetchTotalCount,
  onNearEnd,
  canSave = false,
  saveDisabledReason,
  onSave,
  onDiscard,
  exportContext
}: QueryResultPaneProps): React.JSX.Element {
  const { t, i18n } = useTranslation()
  const hasError = Boolean(error)
  const activePane: StudioPane = hasError && pane === 'messages' ? 'messages' : 'results'
  const [viewMode, setViewMode] = useState<ResultViewMode>('grid')
  const [activeSourceIndex, setActiveSourceIndex] = useState<number | null>(null)
  const [selectedValues, setSelectedValues] = useState<DatabaseCellValue[]>([])
  const [exportSnapshot, setExportSnapshot] = useState<GridExportSnapshot | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const activeDraft = useMemo(() => draft ?? emptyGridDraft(), [draft])

  useEffect(() => {
    setActiveSourceIndex(result && result.rows.length > 0 ? 0 : null)
    setSelectedValues([])
  }, [result])

  useEffect(() => {
    if (viewMode !== 'grid') {
      setSelectedValues([])
    }
  }, [viewMode])

  const handleSumSelectionChange = useCallback((values: DatabaseCellValue[]) => {
    setSelectedValues((current) => {
      if (
        current.length === values.length &&
        current.every((value, index) => value === values[index])
      ) {
        return current
      }
      return values
    })
  }, [])

  const handleExportSnapshotChange = useCallback((snapshot: GridExportSnapshot) => {
    setExportSnapshot(snapshot)
  }, [])

  const openExportDialog = useCallback(() => {
    if (!exportContext) return
    setExportOpen(true)
  }, [exportContext])

  useEffect(() => {
    if (!exportContext) return
    function onKeyDown(event: KeyboardEvent): void {
      if (!visible) return
      if (!isModPressed(event) || !event.shiftKey || event.code !== 'KeyE') return
      const active = document.activeElement
      if (
        active instanceof HTMLInputElement ||
        active instanceof HTMLTextAreaElement ||
        active?.getAttribute('contenteditable') === 'true'
      ) {
        return
      }
      event.preventDefault()
      openExportDialog()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [exportContext, openExportDialog, visible])

  useEffect(() => {
    if (visible) return
    setExportOpen(false)
    window.setTimeout(releaseStaleBodyPointerEvents, 0)
  }, [visible])

  const recordIndex =
    activeSourceIndex && result?.rows[activeSourceIndex]
      ? activeSourceIndex
      : result && result.rows.length > 0
        ? 0
        : null

  const statusMeta = result
    ? result.affectedRows != null && result.columns.length === 0
      ? t('database.studio.affected', {
          count: result.affectedRows,
          ms: Math.round(result.durationMs)
        })
      : browseMode
        ? formatBrowseStatus(
            t,
            result.rows.length + activeDraft.inserts.length,
            browseHasMore,
            browseCapReached,
            browseTotalCount,
            result.durationMs
          )
        : t('database.studio.rowMeta', {
            count: result.rowCount + activeDraft.inserts.length,
            truncated: result.truncated ? t('database.studio.truncated') : '',
            ms: Math.round(result.durationMs)
          })
    : null

  const canFetchTotalCount =
    browseMode &&
    browseTotalCount == null &&
    (browseHasMore || browseCapReached) &&
    Boolean(onFetchTotalCount)

  function navigateRecord(direction: -1 | 1): void {
    if (!result || recordIndex == null) return
    const next = recordIndex + direction
    if (next < 0 || next >= result.rows.length) return
    setActiveSourceIndex(next)
    if (browseHasMore && onNearEnd && next >= result.rows.length - 5) {
      onNearEnd()
    }
  }

  const recordTotalLabel =
    browseTotalCount != null
      ? t('database.studio.browseCountExact', {
          count: browseTotalCount + activeDraft.inserts.length
        })
      : browseMode && (browseHasMore || browseCapReached)
        ? t('database.studio.browseCountMore', { count: result?.rows.length ?? 0 })
        : String(result?.rows.length ?? 0)

  const dirty = hasDirtyDraft(activeDraft)
  const showFooterActions = dirty && Boolean(onSave && onDiscard)
  const columnSum = sumNumericCells(selectedValues)
  const canSum = columnSum !== null
  const formattedSum =
    columnSum == null
      ? null
      : new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 10 }).format(columnSum)
  const clipboardSum =
    columnSum == null
      ? null
      : new Intl.NumberFormat('en-US', {
          useGrouping: false,
          maximumFractionDigits: 10
        }).format(columnSum)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-2">
        <button
          type="button"
          className={cn(
            'h-8 px-2 text-xs',
            activePane === 'results'
              ? 'border-b-2 border-accent text-foreground'
              : 'text-muted hover:text-foreground'
          )}
          onClick={() => onPaneChange('results')}
        >
          {t('database.studio.results')}
        </button>
        {hasError ? (
          <button
            type="button"
            className={cn(
              'relative h-8 px-2 text-xs',
              activePane === 'messages'
                ? 'border-b-2 border-accent text-foreground'
                : 'text-muted hover:text-foreground'
            )}
            onClick={() => onPaneChange('messages')}
            data-testid="studio-messages-tab"
          >
            {t('database.studio.messages')}
            <span
              className="absolute right-0.5 top-1.5 size-1.5 rounded-full bg-red-500"
              aria-hidden
            />
          </button>
        ) : null}
        {activePane === 'messages' && error ? (
          <button
            type="button"
            className="ml-auto inline-flex h-7 items-center gap-1 rounded-sm px-2 text-[11px] text-muted hover:bg-surface-elevated hover:text-foreground"
            data-testid="studio-copy-error"
            onClick={() => void copyToClipboard(error, t('database.studio.errorCopied'))}
          >
            <Copy className="size-3" />
            {t('database.studio.copyError')}
          </button>
        ) : activePane === 'results' && result && result.columns.length > 0 ? (
          <div className="ml-auto flex items-center gap-0.5">
            {exportContext ? (
              <button
                type="button"
                className="inline-flex size-7 items-center justify-center rounded-sm text-muted hover:bg-surface-elevated hover:text-foreground"
                aria-label={t('database.studio.export')}
                data-testid="export-results"
                onClick={openExportDialog}
              >
                <Download className="size-3.5" />
              </button>
            ) : null}
            <button
              type="button"
              className={cn(
                'inline-flex size-7 items-center justify-center rounded-sm',
                viewMode === 'grid'
                  ? 'bg-surface-elevated text-foreground'
                  : 'text-muted hover:text-foreground'
              )}
              aria-pressed={viewMode === 'grid'}
              aria-label={t('database.studio.viewGrid')}
              data-testid="view-mode-grid"
              onClick={() => setViewMode('grid')}
            >
              <Table2 className="size-3.5" />
            </button>
            <button
              type="button"
              className={cn(
                'inline-flex size-7 items-center justify-center rounded-sm',
                viewMode === 'record'
                  ? 'bg-surface-elevated text-foreground'
                  : 'text-muted hover:text-foreground'
              )}
              aria-pressed={viewMode === 'record'}
              aria-label={t('database.studio.viewRecord')}
              data-testid="view-mode-record"
              onClick={() => setViewMode('record')}
            >
              <LayoutList className="size-3.5" />
            </button>
          </div>
        ) : null}
      </div>
      <div className="min-h-0 flex-1">
        {activePane === 'messages' && error ? (
          <pre
            className="select-text whitespace-pre-wrap px-3 py-4 font-mono text-xs text-foreground"
            data-testid="studio-messages"
          >
            {error}
          </pre>
        ) : result ? (
          viewMode === 'record' && result.columns.length > 0 && recordIndex != null ? (
            <QueryResultRecordView
              result={result}
              sourceIndex={recordIndex}
              editable={editable}
              draft={activeDraft}
              onDraftChange={onDraftChange}
              columnMeta={columnMeta}
              onNavigate={navigateRecord}
              canPrev={recordIndex > 0}
              canNext={recordIndex < result.rows.length - 1 || browseHasMore}
              positionLabel={t('database.studio.recordPosition', {
                current: recordIndex + 1,
                total: recordTotalLabel
              })}
            />
          ) : (
            <QueryResultGrid
              result={result}
              editable={editable}
              canPersist={canPersist}
              draft={activeDraft}
              onDraftChange={onDraftChange}
              pkColumns={pkColumns}
              columnMeta={columnMeta}
              rowActions={rowActions}
              onActiveSourceIndexChange={setActiveSourceIndex}
              onSumSelectionChange={handleSumSelectionChange}
              onExportSnapshotChange={exportContext ? handleExportSnapshotChange : undefined}
              onExportRequest={exportContext ? openExportDialog : undefined}
              onNearEnd={browseMode ? onNearEnd : undefined}
            />
          )
        ) : (
          <p className="px-3 py-4 text-xs text-muted">{emptyHint}</p>
        )}
      </div>
      <div
        className="flex h-7 shrink-0 items-center justify-between gap-2 border-t border-border px-2 text-[11px] text-muted"
        data-testid="studio-result-status"
      >
        <div className="flex min-w-0 items-center gap-1">
          {showFooterActions ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="gap-1"
                data-testid="studio-save"
                disabled={!canSave}
                title={saveDisabledReason ?? undefined}
                onClick={onSave}
              >
                <Save className="size-3" />
                {t('common.save')}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                className="gap-1"
                data-testid="studio-discard"
                onClick={onDiscard}
              >
                <X className="size-3" />
                {t('common.cancel')}
              </Button>
            </>
          ) : null}
          {running ? (
            <Loader2 className="size-3.5 animate-spin" aria-label={t('database.studio.run')} />
          ) : hasError && !showFooterActions ? (
            <button
              type="button"
              className="text-red-400 hover:underline"
              onClick={() => onPaneChange('messages')}
            >
              {t('database.studio.errorOpen')}
            </button>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {hasError && showFooterActions ? (
            <button
              type="button"
              className="text-red-400 hover:underline"
              onClick={() => onPaneChange('messages')}
            >
              {t('database.studio.errorOpen')}
            </button>
          ) : null}
          {result && result.columns.length > 0 && viewMode === 'grid' ? (
            <button
              type="button"
              className={cn(
                'inline-flex h-5 items-center gap-1 rounded-sm px-1.5 text-[11px]',
                canSum ? 'text-foreground hover:bg-surface-elevated' : 'cursor-default text-muted'
              )}
              data-testid="studio-column-sum"
              disabled={!canSum}
              aria-label={canSum ? t('database.studio.copySum') : undefined}
              title={canSum ? t('database.studio.copySum') : t('database.studio.sumHint')}
              onClick={() => {
                if (clipboardSum == null) return
                void copyToClipboard(clipboardSum, t('database.studio.sum'))
              }}
            >
              <Sigma className="size-3" />
              {formattedSum != null ? (
                <span className="tabular-nums" data-testid="studio-column-sum-total">
                  {t('database.studio.sumTotal', { value: formattedSum })}
                </span>
              ) : (
                t('database.studio.sum')
              )}
            </button>
          ) : null}
          {!running && !hasError && statusMeta ? (
            canFetchTotalCount ? (
              <button
                type="button"
                className="inline-flex max-w-full items-center gap-1 truncate tabular-nums hover:text-foreground hover:underline"
                data-testid="studio-fetch-total-count"
                disabled={browseCountLoading}
                title={t('database.studio.fetchTotalCount')}
                onClick={onFetchTotalCount}
              >
                {browseCountLoading ? (
                  <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden />
                ) : null}
                <span data-dirty={dirty ? 'true' : undefined}>{statusMeta}</span>
              </button>
            ) : (
              <span className="truncate tabular-nums" data-dirty={dirty ? 'true' : undefined}>
                {statusMeta}
              </span>
            )
          ) : null}
          {hasError && error ? (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-muted hover:text-foreground"
              data-testid="studio-copy-error-footer"
              onClick={() => void copyToClipboard(error, t('database.studio.errorCopied'))}
            >
              <Copy className="size-3" />
              {t('database.studio.copyError')}
            </button>
          ) : null}
        </div>
      </div>
      {exportContext ? (
        <ExportResultDialog
          open={exportOpen}
          onOpenChange={setExportOpen}
          context={exportContext}
          snapshot={exportSnapshot}
        />
      ) : null}
    </div>
  )
}

function formatBrowseStatus(
  t: (key: string, options?: Record<string, unknown>) => string,
  count: number,
  hasMore: boolean,
  capReached: boolean,
  totalCount: number | null,
  durationMs: number
): string {
  const ms = Math.round(durationMs)
  const countLabel =
    totalCount != null
      ? t('database.studio.browseCountExact', { count: totalCount })
      : hasMore || capReached
        ? t('database.studio.browseCountMore', { count })
        : t('database.studio.browseCountExact', { count })
  const base = t('database.studio.browseMeta', { count: countLabel, ms })
  if (capReached && totalCount == null) {
    return `${base}${t('database.studio.browseCap')}`
  }
  return base
}
