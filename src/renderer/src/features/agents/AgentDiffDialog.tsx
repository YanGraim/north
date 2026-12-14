import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@renderer/components/ui/dialog'
import { ScrollArea } from '@renderer/components/ui/scroll-area'
import { Skeleton } from '@renderer/components/ui/skeleton'
import { cn } from '@renderer/lib/utils'
import type { AgentWorkspace } from '@shared/types'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

function lineClass(line: string): string {
  if (line.startsWith('diff --git'))
    return 'mt-3 border-t border-border pt-2 font-semibold text-foreground'
  if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('index '))
    return 'text-faint'
  if (line.startsWith('@@')) return 'text-sky-400'
  if (line.startsWith('+')) return 'bg-emerald-500/10 text-emerald-300'
  if (line.startsWith('-')) return 'bg-red-500/10 text-red-300'
  return 'text-muted'
}

/** Everything the agent changed in its worktree, against the base branch. */
export function AgentDiffDialog({
  workspace,
  open,
  onOpenChange
}: {
  workspace: AgentWorkspace
  open: boolean
  onOpenChange: (open: boolean) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const { data, isLoading } = useQuery({
    queryKey: ['agent-workspaces', 'diff', workspace.id],
    queryFn: () => window.north.agentWorkspaces.diff(workspace.id),
    enabled: open
  })
  const lines = data?.patch ? data.patch.split('\n') : []
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-4xl" data-testid="agent-diff-dialog">
        <DialogHeader>
          <DialogTitle>
            {t('agents.diff.title', { branch: workspace.branch, base: data?.base ?? 'HEAD' })}
          </DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <Skeleton className="h-64 w-full" />
        ) : lines.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{t('agents.diff.empty')}</p>
        ) : (
          <ScrollArea className="h-[60vh] rounded-lg border border-border bg-deep">
            <pre className="p-3 font-mono text-[12px] leading-5">
              {lines.map((line, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static patch lines
                <div key={i} className={cn('px-1 whitespace-pre-wrap break-all', lineClass(line))}>
                  {line || ' '}
                </div>
              ))}
            </pre>
            {data?.truncated ? (
              <p className="px-4 pb-3 text-xs text-amber-400">{t('agents.diff.truncated')}</p>
            ) : null}
          </ScrollArea>
        )}
      </DialogContent>
    </Dialog>
  )
}
