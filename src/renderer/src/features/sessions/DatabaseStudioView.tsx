import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@renderer/components/ui/alert-dialog'
import { Button } from '@renderer/components/ui/button'
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup
} from '@renderer/components/ui/resizable'
import { Switch } from '@renderer/components/ui/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import type { DatabaseExportContext } from '@renderer/features/sessions/ExportResultDialog'
import { QueryResultPane } from '@renderer/features/sessions/QueryResultPane'
import {
  collectUpdatePayloads,
  emptyGridDraft,
  type GridDraft,
  hasDirtyDraft
} from '@renderer/features/sessions/query-result-grid'
import { SchemaTree } from '@renderer/features/sessions/SchemaTree'
import { SessionIdentityBar } from '@renderer/features/sessions/SessionIdentityBar'
import { SqlEditor, type SqlEditorHandle } from '@renderer/features/sessions/SqlEditor'
import { StudioTabBar } from '@renderer/features/sessions/StudioTabBar'
import { TableDataPane } from '@renderer/features/sessions/TableDataPane'
import { releaseStaleBodyPointerEvents } from '@renderer/lib/release-body-pointer-events'
import { toastError } from '@renderer/lib/toast'
import { cn } from '@renderer/lib/utils'
import { characterLimitForColumn } from '@shared/lib/sql-char-length'
import {
  isFullSqlStatement,
  primaryKeyLookupSql,
  queryResultCountSql,
  queryResultPageSql,
  TABLE_BROWSE_PAGE_SIZE,
  TABLE_BROWSE_SOFT_CAP,
  tableBrowseCountSql,
  tableBrowsePageSql,
  tableExportSql
} from '@shared/lib/sql-ident'
import { isMutationWithoutWhere } from '@shared/lib/sql-unsafe'
import {
  filterChangesToTableColumns,
  findRelation,
  parsePrimaryFromRelation,
  resolveUpdatableTarget,
  type UpdatableQueryReason
} from '@shared/lib/sql-updatable-query'
import { buildMutationStatements, primaryKeyColumnNames } from '@shared/lib/sql-update'
import type {
  DatabaseIntrospection,
  DatabaseQueryResult,
  DatabaseRelation,
  DatabaseTxState,
  SqlStudioEngine
} from '@shared/protocols'
import { isSqlStudioEngine } from '@shared/protocols'
import { Check, RefreshCw, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { SavedQueriesMenu } from './SavedQueriesMenu'
import { explainSql } from './sql-format'
import {
  emptyQueryTab,
  neighborTabId,
  type QueryStudioTab,
  resolveOpenTable,
  type StudioPane,
  type StudioTab,
  type TableStudioTab
} from './studio-tabs'

type UnsafePending = {
  tabId: string
  sql: string
  kind: 'query' | 'table-filter'
}

type DatabaseStudioViewProps = {
  sessionId: string
  protocol?: string
  visible: boolean
  title?: string
  clientName?: string | null
  username?: string | null
  host?: string | null
  environmentName?: string | null
  environmentColor?: string | null
}

export function DatabaseStudioView({
  sessionId,
  protocol,
  visible,
  title,
  clientName,
  username,
  host,
  environmentName,
  environmentColor
}: DatabaseStudioViewProps): React.JSX.Element {
  const { t } = useTranslation()
  const engine: SqlStudioEngine = isSqlStudioEngine(protocol) ? protocol : 'postgres'
  const querySeq = useRef(1)
  const tabsRef = useRef<StudioTab[]>([])
  const treeRef = useRef<DatabaseIntrospection | null>(null)
  const [tabs, setTabs] = useState<StudioTab[]>(() => [emptyQueryTab(1)])
  const [activeId, setActiveId] = useState<string>(() => tabs[0]?.id ?? '')
  const [tree, setTree] = useState<DatabaseIntrospection | null>(null)
  const [loadingTree, setLoadingTree] = useState(false)
  const [runningTabId, setRunningTabId] = useState<string | null>(null)
  const runningTabIdRef = useRef<string | null>(null)
  const loadingMoreRef = useRef(false)
  const [editsByTab, setEditsByTab] = useState<Record<string, GridDraft>>({})
  /** Fallback PK names when introspection missed them — keyed by `schema\\0table`. */
  const [pkOverrideByRelation, setPkOverrideByRelation] = useState<Record<string, string[]>>({})
  const pkLookupInFlight = useRef<Set<string>>(new Set())
  const [txState, setTxState] = useState<DatabaseTxState>({
    autoCommit: true,
    inTransaction: false
  })
  const [txBusy, setTxBusy] = useState(false)
  const sqlEditorRef = useRef<SqlEditorHandle | null>(null)
  const [unsafePending, setUnsafePending] = useState<UnsafePending | null>(null)
  const [countLoadingTabId, setCountLoadingTabId] = useState<string | null>(null)

  tabsRef.current = tabs
  treeRef.current = tree
  const activeTab = tabs.find((tab) => tab.id === activeId) ?? tabs[0] ?? null

  const refreshTxState = useCallback(async (): Promise<void> => {
    try {
      const next = await window.north.db.txState({ sessionId })
      setTxState(next)
    } catch {
      // Session may still be connecting; keep last known state.
    }
  }, [sessionId])

  const refreshTree = useCallback(async (): Promise<void> => {
    setLoadingTree(true)
    try {
      const next = await window.north.db.introspect({ sessionId })
      setTree(next)
      setPkOverrideByRelation({})
      pkLookupInFlight.current.clear()
    } catch (err) {
      toastError(err, t('database.studio.introspectError'))
    } finally {
      setLoadingTree(false)
    }
  }, [sessionId, t])

  useEffect(() => {
    void refreshTree()
  }, [refreshTree])

  useEffect(() => {
    void refreshTxState()
  }, [refreshTxState])

  function patchTab(id: string, updater: (tab: StudioTab) => StudioTab): void {
    setTabs((current) => current.map((tab) => (tab.id === id ? updater(tab) : tab)))
  }

  function clearEdits(tabId: string): void {
    setEditsByTab((current) => {
      if (!(tabId in current)) return current
      const { [tabId]: _removed, ...rest } = current
      return rest
    })
  }

  function discardEdits(tabId: string): void {
    setEditsByTab((current) => ({ ...current, [tabId]: emptyGridDraft() }))
  }

  function orderByForTable(schema: string, table: string): string[] | undefined {
    const relation = treeRef.current?.schemas
      .find((node) => node.name === schema)
      ?.tables.find((item) => item.name === table)
    const fromTree = relation ? primaryKeyColumnNames(relation.columns) : []
    const fromOverride = pkOverrideByRelation[`${schema}\0${table}`] ?? []
    const pks = fromTree.length > 0 ? fromTree : fromOverride
    return pks.length > 0 ? pks : undefined
  }

  async function runQuerySql(
    tabId: string,
    sqlText: string,
    options?: { append?: boolean; confirmed?: boolean }
  ): Promise<void> {
    const trimmed = sqlText.trim()
    if (!trimmed) return
    const append = options?.append === true

    if (!append && !options?.confirmed && isMutationWithoutWhere(trimmed)) {
      setUnsafePending({ tabId, sql: trimmed, kind: 'query' })
      return
    }

    const current = tabsRef.current.find((item) => item.id === tabId)
    const originalSql = append
      ? current?.kind === 'query'
        ? (current.executedSql ?? trimmed)
        : trimmed
      : trimmed
    const currentCount = current?.result?.rows.length ?? 0

    if (append) {
      if (
        current?.kind !== 'query' ||
        !current.hasMore ||
        current.browseCapReached ||
        loadingMoreRef.current ||
        runningTabIdRef.current
      ) {
        return
      }
      if (currentCount >= TABLE_BROWSE_SOFT_CAP) {
        patchTab(tabId, (item) =>
          item.kind === 'query' ? { ...item, hasMore: false, browseCapReached: true } : item
        )
        return
      }
      loadingMoreRef.current = true
    } else if (runningTabIdRef.current) {
      return
    }

    const offset = append ? currentCount : 0
    const remaining = TABLE_BROWSE_SOFT_CAP - offset
    const limit = Math.min(TABLE_BROWSE_PAGE_SIZE, Math.max(remaining, 0))
    if (append && limit <= 0) {
      loadingMoreRef.current = false
      patchTab(tabId, (item) =>
        item.kind === 'query' ? { ...item, hasMore: false, browseCapReached: true } : item
      )
      return
    }

    const paged = queryResultPageSql(
      engine,
      originalSql,
      offset,
      append ? limit : TABLE_BROWSE_PAGE_SIZE
    )
    const sql = paged ?? originalSql
    const pageable = paged != null

    runningTabIdRef.current = tabId
    setRunningTabId(tabId)
    if (!append) {
      patchTab(tabId, (item) => ({ ...item, error: null }))
    }

    try {
      const page = await window.north.db.query({ sessionId, sql })
      if (!append) clearEdits(tabId)
      patchTab(tabId, (item) => {
        if (item.kind !== 'query') {
          return { ...item, result: page, error: null, pane: 'results' }
        }
        return mergeQueryPage(item, page, {
          append,
          pageable,
          executedSql: originalSql
        })
      })
      await refreshTxState()
    } catch (err) {
      const message = err instanceof Error ? err.message : t('database.studio.queryError')
      if (!append) {
        patchTab(tabId, (item) => ({ ...item, error: message, pane: 'messages' }))
      }
      toastError(err, t('database.studio.queryError'))
      await refreshTxState()
    } finally {
      runningTabIdRef.current = null
      setRunningTabId(null)
      loadingMoreRef.current = false
    }
  }

  async function runTableBrowse(
    tabId: string,
    options?: { append?: boolean; confirmed?: boolean }
  ): Promise<void> {
    const tab = tabsRef.current.find((item) => item.id === tabId)
    if (tab?.kind !== 'table') return

    const append = options?.append === true
    const filter = tab.filter
    const fullSql = Boolean(filter.trim() && isFullSqlStatement(filter.trim()))
    const currentCount = tab.result?.rows.length ?? 0

    if (!append && fullSql && !options?.confirmed && isMutationWithoutWhere(filter.trim())) {
      setUnsafePending({ tabId, sql: filter.trim(), kind: 'table-filter' })
      return
    }

    if (append) {
      if (fullSql || !tab.hasMore || tab.browseCapReached || loadingMoreRef.current) return
      if (runningTabIdRef.current) return
      if (currentCount >= TABLE_BROWSE_SOFT_CAP) {
        patchTab(tabId, (current) =>
          current.kind === 'table'
            ? { ...current, hasMore: false, browseCapReached: true }
            : current
        )
        return
      }
      loadingMoreRef.current = true
    } else if (runningTabIdRef.current) {
      return
    }

    const offset = append ? currentCount : 0
    const remaining = TABLE_BROWSE_SOFT_CAP - offset
    const limit = Math.min(TABLE_BROWSE_PAGE_SIZE, Math.max(remaining, 0))
    if (append && limit <= 0) {
      loadingMoreRef.current = false
      patchTab(tabId, (current) =>
        current.kind === 'table' ? { ...current, hasMore: false, browseCapReached: true } : current
      )
      return
    }

    runningTabIdRef.current = tabId
    setRunningTabId(tabId)
    if (!append) {
      patchTab(tabId, (current) => ({ ...current, error: null }))
    }

    const sql = tableBrowsePageSql(
      engine,
      tab.schema,
      tab.table,
      filter,
      offset,
      append ? limit : TABLE_BROWSE_PAGE_SIZE,
      orderByForTable(tab.schema, tab.table)
    )

    try {
      const page = await window.north.db.query({ sessionId, sql })
      if (!append) clearEdits(tabId)
      patchTab(tabId, (current) => {
        if (current.kind !== 'table') return current
        return mergeBrowsePage(current, page, { append, fullSql })
      })
      await refreshTxState()
    } catch (err) {
      const message = err instanceof Error ? err.message : t('database.studio.queryError')
      if (!append) {
        patchTab(tabId, (current) => ({ ...current, error: message, pane: 'messages' }))
      }
      toastError(err, t('database.studio.queryError'))
      await refreshTxState()
    } finally {
      runningTabIdRef.current = null
      setRunningTabId(null)
      loadingMoreRef.current = false
    }
  }

  async function runTab(tabId: string, override?: string): Promise<void> {
    const tab = tabsRef.current.find((item) => item.id === tabId)
    if (!tab) return
    if (tab.kind === 'query') {
      await runQuerySql(tabId, override ?? tab.sql)
      return
    }
    if (override != null) {
      await runQuerySql(tabId, override)
      return
    }
    await runTableBrowse(tabId)
  }

  async function cancel(): Promise<void> {
    try {
      await window.north.db.cancel({ sessionId })
    } catch (err) {
      toastError(err, t('database.studio.cancelError'))
    }
  }

  async function fetchTotalRowCount(tabId: string): Promise<void> {
    if (countLoadingTabId) return
    const tab = tabsRef.current.find((item) => item.id === tabId)
    if (!tab) return

    let countSql: string | null = null
    if (tab.kind === 'table') {
      countSql = tableBrowseCountSql(engine, tab.schema, tab.table, tab.filter)
    } else if (tab.executedSql) {
      countSql = queryResultCountSql(engine, tab.executedSql)
    }
    if (!countSql) return

    setCountLoadingTabId(tabId)
    try {
      const result = await window.north.db.query({ sessionId, sql: countSql })
      const row = result.rows[0]
      const raw = row?.cnt ?? row?.CNT ?? (row ? Object.values(row)[0] : undefined)
      const count =
        typeof raw === 'number'
          ? raw
          : typeof raw === 'string'
            ? Number.parseInt(raw, 10)
            : Number.NaN
      if (!Number.isFinite(count)) {
        toastError(t('database.studio.countError'))
        return
      }
      patchTab(tabId, (current) => ({ ...current, totalRowCount: count }))
    } catch (err) {
      toastError(err, t('database.studio.countError'))
    } finally {
      setCountLoadingTabId(null)
    }
  }

  function openTable(schema: string, table: string): void {
    const resolved = resolveOpenTable(tabsRef.current, schema, table)
    tabsRef.current = resolved.tabs
    setTabs(resolved.tabs)
    setActiveId(resolved.activeId)
    if (resolved.browseTabId) {
      void runTableBrowse(resolved.browseTabId)
    }
  }

  function addQuery(): void {
    querySeq.current += 1
    const next = emptyQueryTab(querySeq.current)
    setTabs((current) => [...current, next])
    setActiveId(next.id)
  }

  function closeStudioTab(id: string): void {
    const nextActive = neighborTabId(tabsRef.current, id, activeId)
    setTabs((current) => current.filter((tab) => tab.id !== id))
    clearEdits(id)
    setActiveId(nextActive ?? '')
  }

  const activeRelation = useMemo((): DatabaseRelation | null => {
    if (!tree || activeTab?.kind !== 'table') return null
    const schema = tree.schemas.find((node) => node.name === activeTab.schema)
    return schema?.tables.find((relation) => relation.name === activeTab.table) ?? null
  }, [tree, activeTab])

  const tableColumnNames = useMemo(
    () => activeRelation?.columns.map((column) => column.name) ?? [],
    [activeRelation]
  )

  const parsedFrom = useMemo(() => {
    if (activeTab?.kind !== 'query') return null
    return parsePrimaryFromRelation(activeTab.executedSql ?? activeTab.sql)
  }, [activeTab])

  const relationPkKey = useMemo(() => {
    if (!activeTab) return null
    if (activeTab.kind === 'table') return `${activeTab.schema}\0${activeTab.table}`
    if (!parsedFrom) return null
    const found = findRelation(tree, parsedFrom.schema, parsedFrom.table)
    const schema = found?.schema ?? parsedFrom.schema ?? tree?.schemas[0]?.name ?? ''
    const table = found?.relation.name ?? parsedFrom.table
    return `${schema}\0${table}`
  }, [activeTab, parsedFrom, tree])

  const updatable = useMemo(() => {
    if (!activeTab) return { ok: false as const, reason: 'not-select' as const }
    const resultNames = activeTab.result?.columns.map((column) => column.name) ?? []
    const pkOverride = relationPkKey ? pkOverrideByRelation[relationPkKey] : undefined
    if (activeTab.kind === 'table') {
      return resolveUpdatableTarget(
        { kind: 'table', schema: activeTab.schema, table: activeTab.table },
        { tree, resultColumnNames: resultNames, pkOverride }
      )
    }
    return resolveUpdatableTarget(
      { kind: 'query', sql: activeTab.executedSql ?? activeTab.sql },
      { tree, resultColumnNames: resultNames, pkOverride }
    )
  }, [activeTab, pkOverrideByRelation, relationPkKey, tree])

  const pkColumns = updatable.ok ? updatable.target.pkColumns : []
  const saveTableColumns = updatable.ok ? updatable.target.tableColumnNames : []

  // Fallback when introspection omitted PKs (common on Postgres before pg_catalog fix).
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed by relation; override applied via setState
  useEffect(() => {
    if (!activeTab || !relationPkKey) return
    let schema: string
    let table: string
    if (activeTab.kind === 'table') {
      schema = activeTab.schema
      table = activeTab.table
    } else {
      if (!parsedFrom) return
      const found = findRelation(treeRef.current, parsedFrom.schema, parsedFrom.table)
      schema = found?.schema ?? parsedFrom.schema ?? treeRef.current?.schemas[0]?.name ?? ''
      table = found?.relation.name ?? parsedFrom.table
    }
    const relation = findRelation(treeRef.current, schema, table)?.relation
    if (relation && primaryKeyColumnNames(relation.columns).length > 0) return
    if (pkOverrideByRelation[relationPkKey]?.length) return
    if (pkLookupInFlight.current.has(relationPkKey)) return

    const key = relationPkKey
    pkLookupInFlight.current.add(key)
    let cancelled = false

    void (async () => {
      try {
        const sql = primaryKeyLookupSql(engine, schema, table)
        const result = await window.north.db.query({ sessionId, sql })
        const names = result.rows
          .map((row) => {
            const value = row.column_name ?? row.COLUMN_NAME ?? Object.values(row)[0]
            return typeof value === 'string' && value.length > 0 ? value : null
          })
          .filter((name): name is string => Boolean(name))
        if (!cancelled && names.length > 0) {
          setPkOverrideByRelation((current) =>
            current[key] ? current : { ...current, [key]: names }
          )
        }
      } catch {
        // Lookup is best-effort; Save stays disabled with the no-PK tooltip.
      } finally {
        pkLookupInFlight.current.delete(key)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [engine, parsedFrom, relationPkKey, sessionId, activeTab?.kind, activeTab])

  const activeDraft = activeTab ? (editsByTab[activeTab.id] ?? emptyGridDraft()) : emptyGridDraft()
  const dirty = hasDirtyDraft(activeDraft)
  const isTableTab = activeTab?.kind === 'table'
  const isView = activeRelation?.type === 'view' || (!updatable.ok && updatable.reason === 'view')
  const persistableUpdates = activeTab?.result
    ? collectPersistableUpdates(activeDraft, activeTab.result.rows, saveTableColumns)
    : []
  const hasPersistableWork =
    updatable.ok &&
    (persistableUpdates.length > 0 ||
      (isTableTab && (activeDraft.deletes.length > 0 || activeDraft.inserts.length > 0)))
  const editable = true
  const canPersist = updatable.ok
  const canSave = Boolean(canPersist && hasPersistableWork && dirty && runningTabId == null)

  const saveDisabledReason = saveReasonLabel(t, {
    dirty,
    updatableOk: updatable.ok,
    reason: updatable.ok ? null : updatable.reason,
    hasPersistableWork
  })

  async function saveActiveTab(): Promise<void> {
    if (!activeTab || !canSave || !activeTab.result || !updatable.ok) return
    const target = updatable.target
    try {
      const deleteRows =
        activeTab.kind === 'table'
          ? activeDraft.deletes
              .map((index) => activeTab.result?.rows[index])
              .filter((row): row is NonNullable<typeof row> => Boolean(row))
          : []
      const statements = buildMutationStatements({
        engine,
        schema: target.schema,
        table: target.table,
        pkColumns: target.pkColumns,
        deletes: deleteRows,
        updates: persistableUpdates,
        inserts: activeTab.kind === 'table' ? activeDraft.inserts.map((row) => row.values) : []
      })
      for (const sql of statements) {
        await window.north.db.query({ sessionId, sql })
      }
      clearEdits(activeTab.id)
      await refreshTxState()
      if (activeTab.kind === 'table') {
        await runTableBrowse(activeTab.id)
      } else {
        await runQuerySql(activeTab.id, activeTab.executedSql ?? activeTab.sql)
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : t('database.studio.saveError')
      patchTab(activeTab.id, (tab) => ({ ...tab, error: message, pane: 'messages' }))
      toastError(err, t('database.studio.saveError'))
      await refreshTxState()
    }
  }

  async function setAutoCommit(on: boolean): Promise<void> {
    if (on === txState.autoCommit) return
    setTxBusy(true)
    try {
      const next = await window.north.db.setAutoCommit({ sessionId, autoCommit: on })
      setTxState(next)
    } catch (err) {
      toastError(err, t('database.studio.autoCommitBlocked'))
      await refreshTxState()
    } finally {
      setTxBusy(false)
    }
  }

  async function commitTx(): Promise<void> {
    setTxBusy(true)
    try {
      const next = await window.north.db.commit({ sessionId })
      setTxState(next)
    } catch (err) {
      toastError(err, t('database.studio.txError'))
      await refreshTxState()
    } finally {
      setTxBusy(false)
    }
  }

  async function rollbackTx(): Promise<void> {
    setTxBusy(true)
    try {
      const next = await window.north.db.rollback({ sessionId })
      setTxState(next)
    } catch (err) {
      toastError(err, t('database.studio.txError'))
      await refreshTxState()
    } finally {
      setTxBusy(false)
    }
  }

  const canSaveRef = useRef(false)
  const saveActiveTabRef = useRef(saveActiveTab)
  canSaveRef.current = canSave
  saveActiveTabRef.current = saveActiveTab

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent): void {
      if (!visible) return
      if (!(event.metaKey || event.ctrlKey) || event.code !== 'KeyS') return
      event.preventDefault()
      event.stopPropagation()
      if (!canSaveRef.current) return
      void saveActiveTabRef.current()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [visible])

  useEffect(() => {
    if (visible) {
      window.setTimeout(releaseStaleBodyPointerEvents, 0)
      return
    }
    setUnsafePending(null)
    window.setTimeout(releaseStaleBodyPointerEvents, 0)
  }, [visible])

  const selectedTable =
    activeTab?.kind === 'table' ? { schema: activeTab.schema, table: activeTab.table } : null
  const canRun =
    activeTab != null &&
    (activeTab.kind === 'table' || activeTab.sql.trim().length > 0) &&
    runningTabId == null

  const sessionTitle = title || t('database.studio.title')
  const tableHasMore = activeTab?.kind === 'table' ? activeTab.hasMore : false
  const tableCapReached = activeTab?.kind === 'table' ? activeTab.browseCapReached : false
  const queryHasMore = activeTab?.kind === 'query' ? activeTab.hasMore : false
  const queryCapReached = activeTab?.kind === 'query' ? activeTab.browseCapReached : false
  const txActionHint = txState.autoCommit
    ? t('database.studio.txDisabledAutoCommit')
    : txState.inTransaction
      ? undefined
      : t('database.studio.txDisabledIdle')

  function loadMoreActiveTable(): void {
    if (activeTab?.kind !== 'table') return
    void runTableBrowse(activeTab.id, { append: true })
  }

  function loadMoreActiveQuery(): void {
    if (activeTab?.kind !== 'query' || !activeTab.executedSql) return
    void runQuerySql(activeTab.id, activeTab.executedSql, { append: true })
  }

  const schemaRelation = useMemo((): DatabaseRelation | null => {
    if (!tree) return null
    if (activeTab?.kind === 'table') {
      const schema = tree.schemas.find((node) => node.name === activeTab.schema)
      return schema?.tables.find((relation) => relation.name === activeTab.table) ?? null
    }
    if (!parsedFrom) return null
    return findRelation(tree, parsedFrom.schema, parsedFrom.table)?.relation ?? null
  }, [tree, activeTab, parsedFrom])

  const columnMeta = useMemo(() => {
    const meta: Record<string, { maxLength: number | null; nullable: boolean }> = {}
    for (const column of schemaRelation?.columns ?? []) {
      meta[column.name] = {
        maxLength: characterLimitForColumn(column),
        nullable: column.nullable
      }
    }
    return meta
  }, [schemaRelation])

  const exportContext = useMemo((): DatabaseExportContext | undefined => {
    if (!activeTab?.result || activeTab.result.columns.length === 0) return undefined
    if (activeTab.kind === 'table') {
      return {
        sessionId,
        engine,
        fullQuerySql: tableExportSql(
          engine,
          activeTab.schema,
          activeTab.table,
          activeTab.filter,
          orderByForTable(activeTab.schema, activeTab.table)
        ),
        suggestedName: activeTab.table,
        defaultSqlTableName: `${activeTab.schema}.${activeTab.table}`
      }
    }
    const sql = (activeTab.executedSql ?? activeTab.sql).trim()
    if (!sql) return undefined
    const parsed = parsePrimaryFromRelation(sql)
    let defaultSqlTableName = 'query'
    let suggestedName = 'query'
    if (parsed) {
      const found = findRelation(tree, parsed.schema, parsed.table)
      const schema = found?.schema ?? parsed.schema ?? ''
      const table = found?.relation.name ?? parsed.table
      defaultSqlTableName = schema ? `${schema}.${table}` : table
      suggestedName = table
    }
    return {
      sessionId,
      engine,
      fullQuerySql: sql,
      suggestedName,
      defaultSqlTableName
    }
  }, [activeTab, engine, sessionId, tree, orderByForTable])

  return (
    <div
      className="flex h-full min-h-0 flex-col bg-background"
      style={{ display: visible ? 'flex' : 'none' }}
      data-testid="database-studio"
    >
      <SessionIdentityBar
        username={username}
        host={host}
        clientName={clientName}
        title={sessionTitle}
        environmentName={environmentName}
        environmentColor={environmentColor}
      >
        {txState.inTransaction ? (
          <span
            className="mr-1 truncate text-[11px] text-muted"
            data-testid="database-tx-open"
            title={t('database.studio.inTransaction')}
          >
            {t('database.studio.inTransaction')}
          </span>
        ) : null}
        <div className="flex items-center gap-1.5 text-[11px] text-muted">
          <Switch
            checked={txState.autoCommit}
            disabled={txBusy || (txState.inTransaction && !txState.autoCommit)}
            onCheckedChange={(checked) => void setAutoCommit(checked)}
            aria-label={t('database.studio.autoCommit')}
            data-testid="database-auto-commit"
          />
          <span className="whitespace-nowrap">{t('database.studio.autoCommit')}</span>
        </div>
        <TxActionButton
          testId="database-commit"
          label={t('database.studio.commit')}
          hint={txActionHint}
          disabled={txBusy || txState.autoCommit || !txState.inTransaction}
          onClick={() => void commitTx()}
        >
          <Check className="size-3.5" />
          {t('database.studio.commit')}
        </TxActionButton>
        <TxActionButton
          testId="database-rollback"
          label={t('database.studio.rollback')}
          hint={txActionHint}
          disabled={txBusy || txState.autoCommit || !txState.inTransaction}
          onClick={() => void rollbackTx()}
        >
          <Undo2 className="size-3.5" />
          {t('database.studio.rollback')}
        </TxActionButton>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="gap-1"
          disabled={loadingTree}
          onClick={() => void refreshTree()}
        >
          <RefreshCw className={cn('size-3.5', loadingTree ? 'animate-spin' : '')} />
          {t('database.studio.schema')}
        </Button>
      </SessionIdentityBar>

      <ResizablePanelGroup orientation="horizontal" className="min-h-0 flex-1 p-2">
        <ResizablePanel id="schema" defaultSize="22%" minSize="14%" className="min-w-0">
          <div className="h-full min-h-0 overflow-hidden rounded-xl border border-border bg-surface">
            <SchemaTree
              tree={tree}
              loading={loadingTree}
              selected={selectedTable}
              onOpenTable={openTable}
            />
          </div>
        </ResizablePanel>
        <ResizableHandle className="mx-1 w-1 rounded-full bg-transparent hover:bg-border" />
        <ResizablePanel id="work" defaultSize="78%" minSize="40%" className="min-w-0">
          <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-border bg-surface">
            <StudioTabBar
              tabs={tabs}
              activeId={activeTab?.id ?? null}
              running={runningTabId === activeTab?.id}
              canRun={canRun}
              canFormat={activeTab?.kind === 'query' && activeTab.sql.trim().length > 0}
              onActivate={setActiveId}
              onClose={closeStudioTab}
              onNewQuery={addQuery}
              onRun={() => {
                if (!activeTab) return
                if (activeTab.kind === 'query') {
                  if (!sqlEditorRef.current?.runCurrent()) {
                    void runTab(activeTab.id)
                  }
                  return
                }
                void runTab(activeTab.id)
              }}
              onCancel={() => void cancel()}
              onFormat={
                activeTab?.kind === 'query' ? () => sqlEditorRef.current?.format() : undefined
              }
              canExplain={activeTab?.kind === 'query' && explainSql(engine, activeTab.sql) !== null}
              onExplain={
                activeTab?.kind === 'query' && explainSql(engine, 'SELECT 1') !== null
                  ? () => {
                      const sql = explainSql(engine, activeTab.sql)
                      if (sql) void runTab(activeTab.id, sql)
                    }
                  : undefined
              }
              extra={
                <SavedQueriesMenu
                  database={`${host ?? ''}|${title ?? ''}`}
                  currentSql={activeTab?.kind === 'query' ? activeTab.sql : null}
                  onOpen={(sql) => {
                    querySeq.current += 1
                    const next = { ...emptyQueryTab(querySeq.current), sql }
                    setTabs((current) => [...current, next])
                    setActiveId(next.id)
                  }}
                />
              }
            />
            {activeTab ? (
              activeTab.kind === 'table' ? (
                <TableDataPane
                  key={activeTab.id}
                  visible={visible}
                  filter={activeTab.filter}
                  engine={engine}
                  columns={tableColumnNames}
                  running={runningTabId === activeTab.id}
                  result={activeTab.result}
                  error={activeTab.error}
                  pane={activeTab.pane}
                  editable={editable}
                  canPersist={canPersist}
                  draft={activeDraft}
                  pkColumns={pkColumns}
                  columnMeta={columnMeta}
                  canSave={canSave}
                  saveDisabledReason={saveDisabledReason}
                  browseHasMore={tableHasMore}
                  browseCapReached={tableCapReached}
                  browseTotalCount={activeTab.totalRowCount}
                  browseCountLoading={countLoadingTabId === activeTab.id}
                  onFetchTotalCount={() => void fetchTotalRowCount(activeTab.id)}
                  onFilterChange={(filter) =>
                    patchTab(activeTab.id, (current) =>
                      current.kind === 'table' ? { ...current, filter } : current
                    )
                  }
                  onRun={() => void runTab(activeTab.id)}
                  onLoadMore={loadMoreActiveTable}
                  onPaneChange={(pane) =>
                    patchTab(activeTab.id, (current) => ({ ...current, pane }))
                  }
                  onDraftChange={(draft) =>
                    setEditsByTab((current) => ({ ...current, [activeTab.id]: draft }))
                  }
                  onSave={() => void saveActiveTab()}
                  onDiscard={() => discardEdits(activeTab.id)}
                  rowActions={!isView}
                  exportContext={exportContext}
                />
              ) : (
                <QueryTabPane
                  key={activeTab.id}
                  tab={activeTab}
                  engine={engine}
                  tree={tree}
                  visible={visible}
                  running={runningTabId === activeTab.id}
                  editorRef={sqlEditorRef}
                  editable={editable}
                  canPersist={canPersist}
                  draft={activeDraft}
                  pkColumns={pkColumns}
                  columnMeta={columnMeta}
                  canSave={canSave}
                  saveDisabledReason={saveDisabledReason}
                  browseHasMore={queryHasMore}
                  browseCapReached={queryCapReached}
                  browseTotalCount={activeTab.totalRowCount}
                  browseCountLoading={countLoadingTabId === activeTab.id}
                  onFetchTotalCount={() => void fetchTotalRowCount(activeTab.id)}
                  onLoadMore={loadMoreActiveQuery}
                  onDraftChange={(draft) =>
                    setEditsByTab((current) => ({ ...current, [activeTab.id]: draft }))
                  }
                  onSave={() => void saveActiveTab()}
                  onDiscard={() => discardEdits(activeTab.id)}
                  onSqlChange={(sql) =>
                    patchTab(activeTab.id, (current) =>
                      current.kind === 'query' ? { ...current, sql } : current
                    )
                  }
                  onRun={(sql) => void runTab(activeTab.id, sql)}
                  onPaneChange={(pane) =>
                    patchTab(activeTab.id, (current) => ({ ...current, pane }))
                  }
                  exportContext={exportContext}
                />
              )
            ) : (
              <p className="px-3 py-4 text-xs text-muted">{t('database.studio.emptyTabs')}</p>
            )}
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
      <AlertDialog
        open={unsafePending != null}
        onOpenChange={(open) => {
          if (!open) setUnsafePending(null)
        }}
      >
        <AlertDialogContent data-testid="unsafe-dml-dialog">
          <AlertDialogHeader>
            <AlertDialogTitle>{t('database.studio.unsafeDmlTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('database.studio.unsafeDmlBody')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common.cancel')}</AlertDialogCancel>
            <AlertDialogAction
              data-testid="unsafe-dml-confirm"
              onClick={(event) => {
                event.preventDefault()
                const pending = unsafePending
                setUnsafePending(null)
                if (!pending) return
                if (pending.kind === 'table-filter') {
                  void runTableBrowse(pending.tabId, { confirmed: true })
                } else {
                  void runQuerySql(pending.tabId, pending.sql, { confirmed: true })
                }
              }}
            >
              {t('database.studio.unsafeDmlRun')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function mergeBrowsePage(
  tab: TableStudioTab,
  page: DatabaseQueryResult,
  options: { append: boolean; fullSql: boolean }
): TableStudioTab {
  const { append, fullSql } = options
  if (!append || !tab.result) {
    const hasMore = !fullSql && page.rows.length >= TABLE_BROWSE_PAGE_SIZE
    const capped = page.rows.length >= TABLE_BROWSE_SOFT_CAP
    return {
      ...tab,
      totalRowCount: null,
      result: {
        ...page,
        rows: capped ? page.rows.slice(0, TABLE_BROWSE_SOFT_CAP) : page.rows,
        rowCount: capped ? Math.min(page.rows.length, TABLE_BROWSE_SOFT_CAP) : page.rows.length
      },
      error: null,
      pane: 'results',
      hasMore: hasMore && !capped,
      browseCapReached: capped
    }
  }

  const mergedRows = [...tab.result.rows, ...page.rows]
  const capped = mergedRows.length >= TABLE_BROWSE_SOFT_CAP
  const rows = capped ? mergedRows.slice(0, TABLE_BROWSE_SOFT_CAP) : mergedRows
  const hasMore = !fullSql && !capped && page.rows.length >= TABLE_BROWSE_PAGE_SIZE

  return {
    ...tab,
    result: {
      ...tab.result,
      columns: tab.result.columns.length > 0 ? tab.result.columns : page.columns,
      rows,
      rowCount: rows.length,
      durationMs: page.durationMs,
      truncated: false,
      affectedRows: null
    },
    error: null,
    pane: 'results',
    hasMore,
    browseCapReached: capped
  }
}

function mergeQueryPage(
  tab: QueryStudioTab,
  page: DatabaseQueryResult,
  options: { append: boolean; pageable: boolean; executedSql: string }
): QueryStudioTab {
  const { append, pageable, executedSql } = options
  if (!append || !tab.result) {
    const hasMore = pageable && page.rows.length >= TABLE_BROWSE_PAGE_SIZE
    const capped = page.rows.length >= TABLE_BROWSE_SOFT_CAP
    return {
      ...tab,
      executedSql,
      totalRowCount: null,
      result: {
        ...page,
        rows: capped ? page.rows.slice(0, TABLE_BROWSE_SOFT_CAP) : page.rows,
        rowCount: capped ? Math.min(page.rows.length, TABLE_BROWSE_SOFT_CAP) : page.rows.length
      },
      error: null,
      pane: 'results',
      hasMore: hasMore && !capped,
      browseCapReached: capped
    }
  }

  const mergedRows = [...tab.result.rows, ...page.rows]
  const capped = mergedRows.length >= TABLE_BROWSE_SOFT_CAP
  const rows = capped ? mergedRows.slice(0, TABLE_BROWSE_SOFT_CAP) : mergedRows
  const hasMore = pageable && !capped && page.rows.length >= TABLE_BROWSE_PAGE_SIZE

  return {
    ...tab,
    executedSql,
    result: {
      ...tab.result,
      columns: tab.result.columns.length > 0 ? tab.result.columns : page.columns,
      rows,
      rowCount: rows.length,
      durationMs: page.durationMs,
      truncated: false,
      affectedRows: null
    },
    error: null,
    pane: 'results',
    hasMore,
    browseCapReached: capped
  }
}

function QueryTabPane({
  tab,
  engine,
  tree,
  visible,
  running,
  editorRef,
  editable,
  canPersist,
  draft,
  pkColumns,
  columnMeta,
  canSave,
  saveDisabledReason,
  browseHasMore,
  browseCapReached,
  browseTotalCount,
  browseCountLoading,
  onFetchTotalCount,
  onLoadMore,
  onDraftChange,
  onSave,
  onDiscard,
  onSqlChange,
  onRun,
  onPaneChange,
  exportContext
}: {
  tab: QueryStudioTab
  engine: SqlStudioEngine
  tree: DatabaseIntrospection | null
  visible: boolean
  running: boolean
  editorRef: React.RefObject<SqlEditorHandle | null>
  editable: boolean
  canPersist: boolean
  draft: GridDraft
  pkColumns: readonly string[]
  columnMeta: Record<string, { maxLength: number | null; nullable: boolean }>
  canSave: boolean
  saveDisabledReason: string | null
  browseHasMore: boolean
  browseCapReached: boolean
  browseTotalCount: number | null
  browseCountLoading: boolean
  onFetchTotalCount: () => void
  onLoadMore: () => void
  onDraftChange: (draft: GridDraft) => void
  onSave: () => void
  onDiscard: () => void
  onSqlChange: (sql: string) => void
  onRun: (sql: string) => void
  onPaneChange: (pane: StudioPane) => void
  exportContext?: DatabaseExportContext
}): React.JSX.Element {
  const { t } = useTranslation()

  return (
    <ResizablePanelGroup orientation="vertical" className="h-full min-h-0 flex-1">
      <ResizablePanel id={`editor-${tab.id}`} defaultSize="42%" minSize="20%" className="min-h-0">
        <SqlEditor
          value={tab.sql}
          engine={engine}
          tree={tree}
          onChange={onSqlChange}
          onRun={onRun}
          visible={visible}
          editorRef={editorRef}
        />
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel id={`results-${tab.id}`} defaultSize="58%" minSize="20%" className="min-h-0">
        <QueryResultPane
          visible={visible}
          result={tab.result}
          error={tab.error}
          pane={tab.pane}
          running={running}
          emptyHint={t('database.studio.runHint')}
          onPaneChange={onPaneChange}
          editable={editable}
          canPersist={canPersist}
          draft={draft}
          onDraftChange={onDraftChange}
          pkColumns={pkColumns}
          columnMeta={columnMeta}
          canSave={canSave}
          saveDisabledReason={saveDisabledReason}
          onSave={onSave}
          onDiscard={onDiscard}
          browseMode
          browseHasMore={browseHasMore}
          browseCapReached={browseCapReached}
          browseTotalCount={browseTotalCount}
          browseCountLoading={browseCountLoading}
          onFetchTotalCount={onFetchTotalCount}
          onNearEnd={onLoadMore}
          exportContext={exportContext}
        />
      </ResizablePanel>
    </ResizablePanelGroup>
  )
}

function collectPersistableUpdates(
  draft: GridDraft,
  rows: DatabaseQueryResult['rows'],
  tableColumnNames: readonly string[]
): Array<{
  original: DatabaseQueryResult['rows'][number]
  changes: DatabaseQueryResult['rows'][number]
}> {
  return collectUpdatePayloads(draft.edits, rows, draft.deletes)
    .map((payload) => ({
      original: payload.original,
      changes: filterChangesToTableColumns(payload.changes, tableColumnNames)
    }))
    .filter((payload) => Object.keys(payload.changes).length > 0)
}

function saveReasonLabel(
  t: (key: string) => string,
  options: {
    dirty: boolean
    updatableOk: boolean
    reason: UpdatableQueryReason | null
    hasPersistableWork: boolean
  }
): string | null {
  if (!options.updatableOk && options.reason) {
    switch (options.reason) {
      case 'view':
        return t('database.studio.saveDisabledView')
      case 'no-pk':
      case 'pk-not-in-result':
        return t('database.studio.saveNoPk')
      case 'cte':
      case 'distinct':
      case 'group-by':
      case 'set-op':
        return t('database.studio.saveDisabledAggregated')
      default:
        return t('database.studio.saveDisabledNoTarget')
    }
  }
  if (!options.dirty) return t('database.studio.saveDisabledClean')
  if (!options.hasPersistableWork) return t('database.studio.saveDisabledNoTarget')
  return null
}

function TxActionButton({
  testId,
  label,
  hint,
  disabled,
  onClick,
  children
}: {
  testId: string
  label: string
  hint?: string
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}): React.JSX.Element {
  const button = (
    <Button
      type="button"
      variant="outline"
      size="xs"
      className="gap-1"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      data-testid={testId}
    >
      {children}
    </Button>
  )

  if (!hint) return button

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex">{button}</span>
      </TooltipTrigger>
      <TooltipContent>{hint}</TooltipContent>
    </Tooltip>
  )
}
