import { environmentStatusColor, hasEnvironmentContext } from '@renderer/lib/environment-color'
import { workflowRunFolderLabel } from '@renderer/lib/resolve-connection-environment'
import { shortcutDisplayLabel } from '@renderer/lib/shortcuts'
import { isSplittable, normalizeSplit, pickSplitPartner } from '@renderer/lib/split-view'
import { cn } from '@renderer/lib/utils'
import {
  type SessionTab,
  sessionKindForProtocol,
  useSessionsStore,
  WORKSPACE_TAB_ID
} from '@renderer/stores/sessions-store'
import type { SessionState } from '@shared/protocols'
import {
  Bot,
  Columns2,
  Database,
  FolderOpen,
  Globe,
  LayoutGrid,
  Monitor,
  SquareTerminal,
  Workflow,
  X
} from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

function protocolIconGlyph(tab: SessionTab): React.JSX.Element {
  if (tab.kind === 'workflow-run') return <Workflow className="size-3.5 shrink-0" />
  if (tab.protocol === 'agent-workspace') return <Bot className="size-3.5 shrink-0" />
  if (tab.protocol === 'local-shell') return <SquareTerminal className="size-3.5 shrink-0" />
  if (tab.protocol === 'api') return <Globe className="size-3.5 shrink-0" />

  const kind = tab.sessionKind ?? (tab.protocol ? sessionKindForProtocol(tab.protocol) : undefined)
  switch (kind) {
    case 'desktop':
      return <Monitor className="size-3.5 shrink-0" />
    case 'file-transfer':
      return <FolderOpen className="size-3.5 shrink-0" />
    case 'database':
      return <Database className="size-3.5 shrink-0" />
    default:
      return <SquareTerminal className="size-3.5 shrink-0" />
  }
}

/**
 * Distinct icon per protocol family (SSH/RDP/SFTP/DB/API/agent/local/workflow)
 * so a tab is identifiable at a glance — plus a small state dot overlay,
 * shown only for non-"connected" states so the common case stays uncluttered.
 */
function ProtocolIcon({ tab }: { tab: SessionTab }): React.JSX.Element {
  const showStateDot = tab.state && tab.state !== 'connected'
  return (
    <span className="relative inline-flex shrink-0">
      {protocolIconGlyph(tab)}
      {showStateDot ? (
        <span
          className={cn(
            'absolute -right-0.5 -bottom-0.5 size-1.5 rounded-full ring-1 ring-surface',
            stateDotClass(tab.state, false)
          )}
        />
      ) : null}
    </span>
  )
}

function stateDotClass(state: SessionState | undefined, accented: boolean): string {
  switch (state) {
    case 'connected':
      return accented ? '' : 'bg-emerald-500'
    case 'connecting':
    case 'reconnecting':
      return accented ? 'animate-pulse' : 'bg-amber-400 animate-pulse'
    case 'error':
      return 'bg-red-500'
    case 'closed':
      return 'bg-muted'
    default:
      return 'bg-muted'
  }
}

function TabButton({
  tab,
  index,
  active,
  split,
  onActivate,
  onClose,
  onDragStart,
  onDrop
}: {
  tab: SessionTab
  index: number
  active: boolean
  /** Shown in the right-hand half of a split. */
  split?: boolean
  onActivate: () => void
  onClose?: () => void
  onDragStart: (index: number) => void
  onDrop: (index: number) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const isWorkspace = tab.kind === 'workspace'
  const hasContext = Boolean(tab.environmentName && hasEnvironmentContext(tab.environmentName))
  const accent = hasContext
    ? environmentStatusColor(tab.environmentName ?? '', tab.environmentColor)
    : null
  const rawClientLabel = !isWorkspace
    ? workflowRunFolderLabel(tab.clientName, tab.environmentName)
    : ''
  // Suppress when redundant with the title (e.g. client "logsync" + connection
  // "logsync-01") — a prefix match, not just exact equality, since that's the
  // common case of a client and its connection sharing a name.
  const clientLabel =
    rawClientLabel && !tab.title.toLowerCase().startsWith(rawClientLabel.toLowerCase())
      ? rawClientLabel
      : ''

  return (
    <div
      role="tab"
      tabIndex={0}
      aria-selected={active}
      title={clientLabel ? `${clientLabel} — ${tab.title}` : undefined}
      data-testid={isWorkspace ? 'session-tab-workspace' : undefined}
      draggable={!isWorkspace}
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => {
        if (!isWorkspace) e.preventDefault()
      }}
      onDrop={(e) => {
        e.preventDefault()
        onDrop(index)
      }}
      onClick={onActivate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onActivate()
        }
      }}
      className={cn(
        'group relative flex h-10 max-w-[15rem] shrink-0 items-center gap-2 border-r border-border px-3 text-[12px] transition-colors motion-safe:duration-150',
        isWorkspace && 'min-w-[6.5rem] font-medium',
        active
          ? 'z-[1] -mb-px bg-background text-foreground'
          : split
            ? 'bg-background/60 text-foreground'
            : 'bg-surface text-muted hover:bg-surface-elevated/50 hover:text-foreground'
      )}
      style={
        accent || (isWorkspace && active)
          ? { boxShadow: `inset 0 2px 0 ${accent ?? 'var(--color-accent)'}` }
          : undefined
      }
    >
      {isWorkspace ? (
        <LayoutGrid className="size-3.5 shrink-0 text-accent" />
      ) : (
        <span
          className="flex size-6 shrink-0 items-center justify-center rounded-md bg-surface-elevated"
          style={accent ? { color: accent, backgroundColor: `${accent}1f` } : undefined}
        >
          <ProtocolIcon tab={tab} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="truncate font-medium">
          {isWorkspace ? t('sessions.homeTab') : tab.title}
        </span>
        {!isWorkspace && (clientLabel || (hasContext && tab.environmentName)) ? (
          <span className="truncate text-[10.5px] text-muted">
            {[clientLabel, hasContext && tab.environmentName ? tab.environmentName : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        ) : null}
      </span>
      {!isWorkspace && tab.state === 'connected' ? (
        <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
      ) : null}
      {!isWorkspace && onClose ? (
        <button
          type="button"
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm text-muted opacity-0 transition-opacity group-hover:opacity-100 hover:bg-surface-elevated hover:text-foreground"
          aria-label={`Fechar ${tab.title}`}
          onClick={(e) => {
            e.stopPropagation()
            onClose()
          }}
        >
          <X className="size-3.5" />
        </button>
      ) : null}
    </div>
  )
}

export function SessionTabs(): React.JSX.Element {
  const tabs = useSessionsStore((s) => s.tabs)
  const activeTabId = useSessionsStore((s) => s.activeTabId)
  const setActiveTab = useSessionsStore((s) => s.setActiveTab)
  const closeTab = useSessionsStore((s) => s.closeTab)
  const reorderTabs = useSessionsStore((s) => s.reorderTabs)
  const splitTabId = useSessionsStore((s) => s.splitTabId)
  const toggleSplit = useSessionsStore((s) => s.toggleSplit)
  const { t } = useTranslation()
  const activeSplittable = isSplittable(tabs.find((tab) => tab.id === activeTabId))
  const canSplit = activeSplittable && pickSplitPartner(tabs, activeTabId) !== null
  const splitOn = normalizeSplit(tabs, activeTabId, splitTabId) !== null
  const dragFrom = useRef<number | null>(null)
  const [dragging, setDragging] = useState(false)

  return (
    <div
      role="tablist"
      aria-label="Abas de sessão"
      className={cn(
        'flex h-10 shrink-0 items-stretch overflow-x-auto overflow-y-hidden border-b border-border bg-surface',
        '[-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
        dragging && 'cursor-grabbing'
      )}
    >
      {tabs.map((tab, index) => (
        <TabButton
          key={tab.id}
          tab={tab}
          index={index}
          active={tab.id === activeTabId}
          split={splitOn && tab.id === splitTabId}
          onActivate={() => setActiveTab(tab.id)}
          onClose={
            tab.id === WORKSPACE_TAB_ID
              ? undefined
              : () => {
                  void closeTab(tab.id)
                }
          }
          onDragStart={(from) => {
            dragFrom.current = from
            setDragging(true)
          }}
          onDrop={(to) => {
            const from = dragFrom.current
            dragFrom.current = null
            setDragging(false)
            if (from === null || from === to) return
            reorderTabs(from, to)
          }}
        />
      ))}
      <div className="ml-auto flex shrink-0 items-center px-2">
        <button
          type="button"
          data-testid="split-toggle"
          aria-pressed={splitOn}
          disabled={!splitOn && !canSplit}
          title={`${t(splitOn ? 'sessions.unsplit' : 'sessions.split')} (${shortcutDisplayLabel('splitView')})`}
          aria-label={t(splitOn ? 'sessions.unsplit' : 'sessions.split')}
          onClick={toggleSplit}
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-md transition-colors disabled:opacity-35',
            splitOn
              ? 'bg-surface-elevated text-foreground'
              : 'text-muted hover:bg-surface-elevated/60 hover:text-foreground'
          )}
        >
          <Columns2 className="size-4" />
        </button>
      </div>
    </div>
  )
}
