import { Switch } from '@renderer/components/ui/switch'
import { isApplePlatform } from '@renderer/lib/platform'
import { shortcutDisplayLabel } from '@renderer/lib/shortcuts'
import { isSplittable, type SessionLayout, visiblePanes } from '@renderer/lib/split-view'
import { broadcastPlan } from '@renderer/lib/terminal/broadcast'
import { cn } from '@renderer/lib/utils'
import { useBroadcastStore } from '@renderer/stores/broadcast-store'
import { useSessionsStore } from '@renderer/stores/sessions-store'
import { Columns2, Grid2x2, type LucideIcon, Rows2, Square } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

const LAYOUTS: { id: SessionLayout; icon: LucideIcon }[] = [
  { id: 'single', icon: Square },
  { id: 'columns', icon: Columns2 },
  { id: 'rows', icon: Rows2 },
  { id: 'grid', icon: Grid2x2 }
]

function Hint({ keys, label }: { keys: string; label: string }): React.JSX.Element {
  return (
    <span className="whitespace-nowrap">
      <kbd className="rounded border border-border px-1.5 py-px font-sans text-[10.5px]">
        {keys}
      </kbd>{' '}
      {label}
    </span>
  )
}

/** Layout of the open sessions and "type in all", above the panes. */
export function SessionToolbar(): React.JSX.Element {
  const { t } = useTranslation()
  const tabs = useSessionsStore((s) => s.tabs)
  const activeTabId = useSessionsStore((s) => s.activeTabId)
  const layout = useSessionsStore((s) => s.layout)
  const paneIds = useSessionsStore((s) => s.paneIds)
  const setLayout = useSessionsStore((s) => s.setLayout)
  const enabled = useBroadcastStore((s) => s.enabled)
  const setEnabled = useBroadcastStore((s) => s.setEnabled)

  const panes = visiblePanes({ tabs, activeTabId, layout, paneIds })
  const plan = broadcastPlan(tabs.filter((tab) => panes.includes(tab.id)))
  const sessionCount = tabs.filter(isSplittable).length
  const audience = plan.sessionIds.join()

  // A different set of sessions is a different decision: ask for it again.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset when the audience changes
  useEffect(() => setEnabled(false), [audience, setEnabled])

  const mod = isApplePlatform() ? '⌘⌥' : 'Ctrl+Alt+'
  return (
    <div
      data-testid="session-toolbar"
      className="@container flex h-11 shrink-0 items-center gap-3 border-b border-border bg-deep px-3 text-[13px]"
    >
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset would bring its own box */}
      <div
        role="group"
        aria-label={t('sessions.layout.label')}
        className="flex gap-0.5 rounded-[9px] border border-border bg-background p-0.5"
      >
        {LAYOUTS.map(({ id, icon: Icon }) => (
          <button
            key={id}
            type="button"
            data-testid={`layout-${id}`}
            aria-label={t(`sessions.layout.${id}`)}
            title={t(`sessions.layout.${id}`)}
            aria-pressed={layout === id}
            disabled={id !== 'single' && sessionCount < 2}
            onClick={() => setLayout(id)}
            className={cn(
              'flex h-7 w-[30px] items-center justify-center rounded-[7px] transition-colors',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35',
              layout === id
                ? 'bg-surface-elevated text-foreground'
                : 'text-muted enabled:hover:text-foreground'
            )}
          >
            <Icon className="size-3.5" />
          </button>
        ))}
      </div>
      <span className="flex items-center gap-2 whitespace-nowrap text-muted">
        <Switch
          checked={enabled && plan.blocked === null}
          disabled={plan.blocked !== null}
          onCheckedChange={setEnabled}
          aria-label={t('sessions.broadcast.label')}
          data-testid="broadcast-switch"
        />
        {t('sessions.broadcast.label')}
      </span>
      {plan.blocked && plan.blocked !== 'few' ? (
        <span className="hidden min-w-0 truncate text-[12px] text-faint @2xl:inline">
          {t(`sessions.broadcast.${plan.blocked}`)}
        </span>
      ) : null}
      {enabled && plan.blocked === null ? (
        <span className="min-w-0 truncate text-[12px] font-medium text-amber-500">
          {t('sessions.broadcast.on', { count: plan.sessionIds.length })}
        </span>
      ) : null}
      <span className="ml-auto hidden shrink-0 gap-3.5 text-[11.5px] text-faint @4xl:flex">
        <Hint keys={shortcutDisplayLabel('splitView')} label={t('sessions.hint.split')} />
        <Hint keys={`${mod}←→`} label={t('sessions.hint.pane')} />
        <Hint keys={shortcutDisplayLabel('toggleSidebar')} label={t('sessions.hint.clients')} />
      </span>
    </div>
  )
}
