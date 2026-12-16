import { Button } from '@renderer/components/ui/button'
import { Input } from '@renderer/components/ui/input'
import { Label } from '@renderer/components/ui/label'
import {
  useApprovePipelineRun,
  useCancelPipelineRun,
  usePipelineRunDetail
} from '@renderer/hooks/use-pipelines'
import { cn } from '@renderer/lib/utils'
import type { PipelineRun, PipelineRunStatus, PipelineRunStep } from '@shared/types'
import {
  ChevronDown,
  ChevronRight,
  CircleCheck,
  CircleDashed,
  CircleMinus,
  CircleSlash,
  CircleX,
  Loader2,
  ShieldAlert,
  Square
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

export function RunStatusIcon({
  status,
  className
}: {
  status: PipelineRunStatus
  className?: string
}): React.JSX.Element {
  const c = cn('size-4 shrink-0', className)
  switch (status) {
    case 'success':
      return <CircleCheck className={cn(c, 'text-emerald-400')} />
    case 'failed':
      return <CircleX className={cn(c, 'text-red-400')} />
    case 'running':
      return <Loader2 className={cn(c, 'animate-spin text-amber-400')} />
    case 'cancelled':
      return <CircleSlash className={cn(c, 'text-muted')} />
    case 'skipped':
      return <CircleMinus className={cn(c, 'text-muted')} />
    default:
      return <CircleDashed className={cn(c, 'text-muted')} />
  }
}

export function formatDuration(from: string | null, to: string | null, now = Date.now()): string {
  if (!from) return ''
  const ms = (to ? Date.parse(to) : now) - Date.parse(from)
  if (!Number.isFinite(ms) || ms < 0) return ''
  const s = Math.round(ms / 1000)
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return `${m}m ${s % 60}s`
}

/** Aggregate status of a job instance from its steps. */
function instanceStatus(steps: PipelineRunStep[]): PipelineRunStatus {
  const st = steps.map((s) => s.status)
  if (st.includes('running')) return 'running'
  if (st.includes('failed')) return 'failed'
  if (st.includes('cancelled')) return 'cancelled'
  if (st.every((s) => s === 'skipped')) return 'skipped'
  if (st.includes('queued')) return 'queued'
  return 'success'
}

function StepRow({
  step,
  open,
  onToggle
}: {
  step: PipelineRunStep
  open: boolean
  onToggle: () => void
}): React.JSX.Element {
  const logRef = useRef<HTMLPreElement>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: scroll on each new log chunk
  useEffect(() => {
    const el = logRef.current
    if (el && step.status === 'running') el.scrollTop = el.scrollHeight
  }, [step.log, step.status])
  const [, tick] = useState(0)
  useEffect(() => {
    if (step.status !== 'running') return
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [step.status])
  return (
    <li
      className="border-b border-border last:border-b-0"
      data-testid={`pipeline-step-${step.key}`}
    >
      <button
        type="button"
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-[13px] hover:bg-surface-elevated"
      >
        {open ? (
          <ChevronDown className="size-3.5 text-muted" />
        ) : (
          <ChevronRight className="size-3.5 text-muted" />
        )}
        <RunStatusIcon status={step.status} />
        <span className="min-w-0 flex-1 truncate">{step.name}</span>
        {step.exitCode != null && step.exitCode !== 0 ? (
          <span className="font-mono text-[11px] text-red-400">exit {step.exitCode}</span>
        ) : null}
        <span className="w-14 text-right font-mono text-[11px] text-muted">
          {formatDuration(step.startedAt, step.finishedAt)}
        </span>
      </button>
      {open ? (
        <pre
          ref={logRef}
          className="max-h-96 overflow-auto bg-background px-4 py-2 font-mono text-[12px] leading-5 whitespace-pre-wrap text-foreground/90"
        >
          {step.log || '…'}
        </pre>
      ) : null}
    </li>
  )
}

function ApprovalBanner({
  title,
  pending,
  busy,
  onAnswer
}: {
  title: string
  pending: NonNullable<PipelineRun['pendingApproval']>
  busy: boolean
  onAnswer: (approved: boolean, value?: string) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [value, setValue] = useState(pending.edit?.value ?? '')
  const edit = pending.edit
  const invalid = Boolean(
    edit && (!value.trim() || (edit.pattern && !new RegExp(edit.pattern).test(value.trim())))
  )
  return (
    <div
      className="flex items-start gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-3"
      data-testid="pipeline-approval"
    >
      <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-400" />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="text-sm font-semibold">{title}</div>
        {pending.message ? (
          <pre className="font-mono text-xs whitespace-pre-wrap text-foreground/90">
            {pending.message}
          </pre>
        ) : null}
        {edit ? (
          <div className="flex max-w-md flex-col gap-1">
            <Label htmlFor="pipeline-approval-value" className="text-xs">
              {edit.label}
            </Label>
            <Input
              id="pipeline-approval-value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="h-8 font-mono text-xs"
              aria-invalid={invalid}
              data-testid="pipeline-approval-value"
            />
            {invalid ? (
              <span className="text-[11px] text-red-400">{t('pipelines.approval.invalid')}</span>
            ) : null}
          </div>
        ) : null}
      </div>
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => onAnswer(false)}
        data-testid="pipeline-reject"
      >
        {t('pipelines.approval.reject')}
      </Button>
      <Button
        size="sm"
        disabled={busy || invalid}
        onClick={() => onAnswer(true, edit ? value.trim() : undefined)}
        data-testid="pipeline-approve"
      >
        {t('pipelines.approval.approve')}
      </Button>
    </div>
  )
}

export function PipelineRunView({ runId }: { runId: string }): React.JSX.Element {
  const { t } = useTranslation()
  const detail = usePipelineRunDetail(runId)
  const cancel = useCancelPipelineRun()
  const approve = useApprovePipelineRun()
  const run = detail.data
  const instances = useMemo(() => {
    const map = new Map<string, PipelineRunStep[]>()
    for (const s of run?.steps ?? []) {
      const k = `${s.jobId}\u0000${s.target}`
      map.set(k, [...(map.get(k) ?? []), s])
    }
    const order = run?.definition.jobs.map((j) => j.id) ?? []
    return [...map.entries()]
      .map(([k, steps]) => {
        const [jobId = '', target = ''] = k.split('\u0000')
        return { key: k, jobId, target, steps: steps.sort((a, b) => a.index - b.index) }
      })
      .sort((a, b) => order.indexOf(a.jobId) - order.indexOf(b.jobId))
  }, [run])
  const [selected, setSelected] = useState<string | null>(null)
  const [open, setOpen] = useState<Set<string>>(new Set())
  const current = instances.find((i) => i.key === selected) ?? instances[0]

  // Follow the running step: open it automatically.
  const runningKey = current?.steps.find(
    (s) => s.status === 'running' || s.status === 'failed'
  )?.key
  useEffect(() => {
    if (runningKey) setOpen((o) => (o.has(runningKey) ? o : new Set(o).add(runningKey)))
  }, [runningKey])

  if (!run) return <div className="p-6 text-sm text-muted">{t('pipelines.loading')}</div>
  const jobName = (id: string): string => run.definition.jobs.find((j) => j.id === id)?.name ?? id

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="pipeline-run-view">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3">
        <RunStatusIcon status={run.status} className="size-5" />
        <div className="min-w-0">
          <div className="text-sm font-semibold">{t(`pipelines.status.${run.status}`)}</div>
          <div className="text-xs text-muted">
            {t(`pipelines.trigger.${run.trigger}`)}
            {run.actor ? ` · ${t('pipelines.by', { name: run.actor })}` : ''} ·{' '}
            {new Date(run.startedAt).toLocaleString()} ·{' '}
            {formatDuration(run.startedAt, run.finishedAt)}
          </div>
        </div>
        {run.error ? <span className="truncate text-xs text-red-400">{run.error}</span> : null}
        {run.status === 'running' ? (
          <Button
            variant="outline"
            size="sm"
            className="ml-auto"
            onClick={() => cancel.mutate(run.id)}
            disabled={cancel.isPending}
            data-testid="pipeline-cancel"
          >
            <Square /> {t('pipelines.cancel')}
          </Button>
        ) : null}
      </div>
      {Object.keys(run.inputs).length > 0 ? (
        <div className="flex flex-wrap gap-1.5 border-b border-border px-4 py-2">
          {Object.entries(run.inputs).map(([k, v]) => (
            <span
              key={k}
              className="rounded-md bg-surface-elevated px-2 py-0.5 font-mono text-[11px]"
            >
              <span className="text-muted">{k}=</span>
              {v}
            </span>
          ))}
        </div>
      ) : null}
      {run.pendingApproval ? (
        <ApprovalBanner
          key={`${run.id}-${run.pendingApproval.jobId}`}
          title={t('pipelines.approval.title', { job: jobName(run.pendingApproval.jobId) })}
          pending={run.pendingApproval}
          busy={approve.isPending}
          onAnswer={(approved, value) => approve.mutate({ runId: run.id, approved, value })}
        />
      ) : null}
      <div className="flex min-h-0 flex-1">
        <nav
          className="w-60 shrink-0 overflow-y-auto border-r border-border p-2"
          aria-label={t('pipelines.jobs')}
        >
          {instances.map((i) => (
            <button
              type="button"
              key={i.key}
              onClick={() => setSelected(i.key)}
              className={cn(
                'flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-surface-elevated',
                current?.key === i.key && 'bg-surface-elevated'
              )}
            >
              <RunStatusIcon status={instanceStatus(i.steps)} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{jobName(i.jobId)}</span>
                <span className="block truncate text-[11px] text-muted">{i.target}</span>
              </span>
            </button>
          ))}
        </nav>
        <div className="min-w-0 flex-1 overflow-y-auto">
          {current ? (
            <ul className="m-3 overflow-hidden rounded-lg border border-border">
              {current.steps.map((s) => (
                <StepRow
                  key={s.key}
                  step={s}
                  open={open.has(s.key)}
                  onToggle={() =>
                    setOpen((o) => {
                      const n = new Set(o)
                      if (n.has(s.key)) n.delete(s.key)
                      else n.add(s.key)
                      return n
                    })
                  }
                />
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  )
}
