import { ConfirmDeleteDialog } from '@renderer/components/ConfirmDeleteDialog'
import { StatusPill } from '@renderer/components/StatusPill'
import { Button } from '@renderer/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@renderer/components/ui/tooltip'
import {
  useAgentWorkspaceStats,
  useDeleteAgentWorkspace
} from '@renderer/hooks/use-agent-workspaces'
import { useClaudeUsage } from '@renderer/hooks/use-claude-usage'
import { lastLines, terminalActivity } from '@renderer/lib/terminal/terminal-activity'
import { cn } from '@renderer/lib/utils'
import { openAgentWorkspaceSession, useSessionsStore } from '@renderer/stores/sessions-store'
import type { AgentWorkspace } from '@shared/types'
import { Bot, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AgentDiffDialog } from './AgentDiffDialog'

const WAITING_AFTER_MS = 8000

type AgentWorkspaceCardProps = {
  workspace: AgentWorkspace
  onDragStart: (id: string) => void
}

export function AgentWorkspaceCard({
  workspace,
  onDragStart
}: AgentWorkspaceCardProps): React.JSX.Element {
  const { t } = useTranslation()
  const deleteWorkspace = useDeleteAgentWorkspace()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const openTab = useSessionsStore((s) =>
    s.tabs.find((tab) => tab.agentWorkspaceId === workspace.id)
  )
  const hasSession = Boolean(openTab)
  const { data: stats } = useAgentWorkspaceStats(workspace.id)
  const { data: claudeUsage } = useClaudeUsage(openTab?.sessionId, Boolean(openTab?.sessionId))
  const [showDiff, setShowDiff] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!openTab?.sessionId) return
    const id = window.setInterval(() => setNow(Date.now()), 2000)
    return () => window.clearInterval(id)
  }, [openTab?.sessionId])
  const activity = terminalActivity(openTab?.sessionId)
  // A live agent that stopped printing is almost always waiting at its prompt for an answer.
  const waiting = Boolean(activity && hasSession && now - activity.at > WAITING_AFTER_MS)
  const question = waiting && activity ? lastLines(activity.tail, 3) : []

  return (
    <li
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData('text/plain', workspace.id)
        onDragStart(workspace.id)
      }}
      className="group flex flex-col gap-2 rounded-md border border-border bg-surface p-3 hover:bg-surface-elevated/40"
    >
      <div className="flex items-center gap-2">
        <Bot className="size-4 shrink-0 text-accent" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
          {workspace.repoName}
        </span>
        <StatusPill
          tone={
            stats?.merged ? 'neutral' : waiting ? 'warning' : hasSession ? 'success' : 'neutral'
          }
        >
          {stats?.merged
            ? t('agents.status.merged')
            : waiting
              ? t('agents.status.waiting')
              : hasSession
                ? t('agents.status.running')
                : t('agents.status.idle')}
        </StatusPill>
      </div>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-mono text-[11px] text-muted">{workspace.branch}</span>
        {stats && (stats.added > 0 || stats.removed > 0) ? (
          <span
            className="shrink-0 font-mono text-[11px]"
            title={t('agents.files', { count: stats.files })}
            data-testid="agent-diffstat"
          >
            <span className="text-emerald-400">+{stats.added}</span>{' '}
            <span className="text-red-400">−{stats.removed}</span>
          </span>
        ) : null}
        {claudeUsage ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px] text-muted">
                <span
                  className={cn(
                    'size-1.5 rounded-full',
                    claudeUsage.percentOfWindow >= 90
                      ? 'bg-red-500'
                      : claudeUsage.percentOfWindow >= 70
                        ? 'bg-yellow-500'
                        : 'bg-emerald-500'
                  )}
                  aria-hidden
                />
                {claudeUsage.percentOfWindow}%
              </span>
            </TooltipTrigger>
            <TooltipContent side="top" className="font-mono text-[11px]">
              Contexto: {claudeUsage.totalTokens.toLocaleString('pt-BR')} /{' '}
              {claudeUsage.contextWindow.toLocaleString('pt-BR')} tok ({claudeUsage.percentOfWindow}
              %)
            </TooltipContent>
          </Tooltip>
        ) : null}
      </div>
      {workspace.taskNote ? (
        <p className="line-clamp-2 text-xs text-muted">{workspace.taskNote}</p>
      ) : null}
      {question.length > 0 ? (
        <div
          className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-2"
          data-testid="agent-question"
        >
          <p className="mb-1 text-[11px] font-semibold text-amber-400">{t('agents.askedYou')}</p>
          <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-4 text-foreground/90">
            {question.join('\n')}
          </pre>
        </div>
      ) : null}
      <div
        className={cn(
          'mt-1 flex items-center gap-1.5 transition-opacity',
          waiting ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
        )}
      >
        <Button
          type="button"
          size="xs"
          variant="outline"
          className="flex-1"
          onClick={() => void openAgentWorkspaceSession(workspace)}
        >
          {hasSession ? t('agents.openTerminal') : t('agents.openSession')}
        </Button>
        <Button
          type="button"
          size="xs"
          variant="ghost"
          onClick={() => setShowDiff(true)}
          data-testid="agent-show-diff"
        >
          {t('agents.showChanges')}
        </Button>
        <Button
          type="button"
          size="icon-xs"
          variant="ghost"
          className="text-destructive"
          title={t('agents.delete')}
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>

      <AgentDiffDialog workspace={workspace} open={showDiff} onOpenChange={setShowDiff} />
      <ConfirmDeleteDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('agents.deleteConfirmTitle')}
        description={t('agents.deleteConfirmDescription', { path: workspace.worktreePath })}
        confirming={deleteWorkspace.isPending}
        onConfirm={async () => {
          await deleteWorkspace.mutateAsync({ id: workspace.id })
          setConfirmDelete(false)
        }}
      />
    </li>
  )
}
