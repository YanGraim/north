import { ConfirmDeleteDialog } from '@renderer/components/ConfirmDeleteDialog'
import { EmptyState } from '@renderer/components/EmptyState'
import { StatusPill } from '@renderer/components/StatusPill'
import { Button } from '@renderer/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@renderer/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@renderer/components/ui/dropdown-menu'
import { Input } from '@renderer/components/ui/input'
import { Label } from '@renderer/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@renderer/components/ui/select'
import { toast } from '@renderer/components/ui/sonner'
import { Switch } from '@renderer/components/ui/switch'
import {
  useDeletePipeline,
  useLastPipelineRuns,
  usePipelineConnections,
  usePipelineRunEvents,
  usePipelineRuns,
  usePipelines,
  useRunPipeline,
  useSavePipeline,
  useSetPipelineSecret
} from '@renderer/hooks/use-pipelines'
import { cn } from '@renderer/lib/utils'
import { PIPELINE_TEMPLATES, type PipelineTemplateId } from '@shared/lib/pipeline-templates'
import { parsePipelineYaml, resolvePipelineInputs } from '@shared/lib/pipeline-yaml'
import type { Pipeline, PipelineInputDef } from '@shared/types'
import { KeyRound, Play, Plus, Trash2, Workflow } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { formatDuration, PipelineRunView, RunStatusIcon } from './PipelineRunView'
import { PipelineYamlEditor } from './PipelineYamlEditor'

type Tab = 'runs' | 'edit' | 'secrets'
const NEW = '__new__'

function errorText(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  return msg.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '')
}

function RunInputsDialog({
  defs,
  pending,
  onClose,
  onRun
}: {
  defs: PipelineInputDef[]
  pending: boolean
  onClose: () => void
  onRun: (values: Record<string, string>) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(defs.map((d) => [d.id, d.default ?? '']))
  )
  const { missing } = resolvePipelineInputs(defs, values)
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('pipelines.inputsTitle')}</DialogTitle>
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (missing.length === 0) onRun(values)
          }}
        >
          {defs.map((d) => (
            <div key={d.id} className="flex flex-col gap-1.5">
              <Label htmlFor={`pipeline-input-${d.id}`}>{d.description}</Label>
              {d.options.length > 0 ? (
                <Select
                  value={values[d.id] || undefined}
                  onValueChange={(v) => setValues((o) => ({ ...o, [d.id]: v }))}
                >
                  <SelectTrigger
                    id={`pipeline-input-${d.id}`}
                    data-testid={`pipeline-input-${d.id}`}
                  >
                    <SelectValue placeholder={t('pipelines.choose')} />
                  </SelectTrigger>
                  <SelectContent>
                    {d.options.map((o) => (
                      <SelectItem key={o} value={o}>
                        {o}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  id={`pipeline-input-${d.id}`}
                  value={values[d.id] ?? ''}
                  onChange={(e) => setValues((o) => ({ ...o, [d.id]: e.target.value }))}
                  data-testid={`pipeline-input-${d.id}`}
                />
              )}
            </div>
          ))}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('pipelines.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={pending || missing.length > 0}
              data-testid="pipeline-run-confirm"
            >
              <Play /> {t('pipelines.run')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function missingSecrets(p: Pipeline): string[] {
  const parsed = parsePipelineYaml(p.yaml)
  return parsed.ok ? parsed.definition.secrets.filter((n) => !p.secretNames.includes(n)) : []
}

function RunsTab({ pipeline }: { pipeline: Pipeline }): React.JSX.Element {
  const { t } = useTranslation()
  const runs = usePipelineRuns(pipeline.id)
  const [selected, setSelected] = useState<string | null>(null)
  const list = runs.data ?? []
  const current = list.find((r) => r.id === selected) ?? list[0]
  // A new run takes the view.
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset only when a newer run appears
  const newest = list[0]?.id
  useEffect(() => setSelected(null), [newest])

  if (list.length === 0) {
    return (
      <EmptyState
        icon={Play}
        title={t('pipelines.noRuns')}
        description={t('pipelines.noRunsHint')}
      />
    )
  }
  return (
    <div className="flex h-full min-h-0">
      <ul
        className="w-56 shrink-0 overflow-y-auto border-r border-border p-2"
        data-testid="pipeline-runs"
      >
        {list.map((r) => (
          <li key={r.id}>
            <button
              type="button"
              onClick={() => setSelected(r.id)}
              className={cn(
                'flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-surface-elevated',
                current?.id === r.id && 'bg-surface-elevated'
              )}
            >
              <RunStatusIcon status={r.status} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px]">
                  {new Date(r.startedAt).toLocaleString()}
                </span>
                <span className="block truncate text-muted">
                  {r.actor ?? t(`pipelines.trigger.${r.trigger}`)} ·{' '}
                  {formatDuration(r.startedAt, r.finishedAt)}
                </span>
              </span>
            </button>
          </li>
        ))}
      </ul>
      <div className="min-w-0 flex-1">
        {current ? <PipelineRunView runId={current.id} /> : null}
      </div>
    </div>
  )
}

function EditTab({
  pipeline,
  template,
  onSaved
}: {
  pipeline: Pipeline | null
  template: PipelineTemplateId
  onSaved: (p: Pipeline) => void
}): React.JSX.Element {
  const { t } = useTranslation()
  const [yaml, setYaml] = useState(pipeline?.yaml ?? PIPELINE_TEMPLATES[template])
  const [triggers, setTriggers] = useState(pipeline?.triggersEnabled ?? false)
  const save = useSavePipeline()
  const connections = usePipelineConnections()
  const parsed = useMemo(() => parsePipelineYaml(yaml), [yaml])
  const issues = parsed.ok ? [] : parsed.issues
  const names = (connections.data ?? []).map((c) => c.name)
  const def = parsed.ok ? parsed.definition : null
  const unknownTargets = def
    ? [...new Set(def.jobs.flatMap((j) => j.runsOn))].filter(
        (r) =>
          !r.includes('${{') &&
          !(connections.data ?? []).some(
            (c) => c.id === r || c.name.trim().toLowerCase() === r.trim().toLowerCase()
          )
      )
    : []
  const hasTriggers = Boolean(def && (def.schedule.length > 0 || def.poll))
  const dirty = !pipeline || yaml !== pipeline.yaml || triggers !== pipeline.triggersEnabled

  const submit = (): void => {
    save.mutate(
      { id: pipeline?.id, yaml, triggersEnabled: triggers },
      {
        onSuccess: (p) => {
          toast.success(t('pipelines.saved'))
          onSaved(p)
        },
        onError: (e) => toast.error(errorText(e))
      }
    )
  }

  return (
    <div className="flex h-full min-h-0 gap-4 p-4">
      <div className="min-w-0 flex-1">
        <PipelineYamlEditor
          value={yaml}
          onChange={setYaml}
          errorLines={issues.flatMap((i) => (i.line ? [i.line] : []))}
          connections={names}
          secrets={def?.secrets ?? pipeline?.secretNames ?? []}
        />
      </div>
      <aside className="flex w-72 shrink-0 flex-col gap-4 overflow-y-auto text-[13px]">
        <section className="rounded-lg border border-border p-3">
          <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
            {t('pipelines.validation')}
          </h3>
          {issues.length === 0 ? (
            <StatusPill tone="success">{t('pipelines.valid')}</StatusPill>
          ) : (
            <ul className="flex flex-col gap-1.5" data-testid="pipeline-issues">
              {issues.map((i) => (
                <li key={`${i.line}-${i.message}`} className="text-xs text-red-400">
                  {i.line ? <span className="font-mono">L{i.line} </span> : null}
                  {i.path ? <span className="font-mono">{i.path}: </span> : null}
                  {t(`pipelines.issues.${i.code}`, {
                    value: i.value ?? '',
                    interpolation: { escapeValue: false }
                  })}
                </li>
              ))}
            </ul>
          )}
          {unknownTargets.length > 0 ? (
            <p className="mt-2 text-xs text-amber-400">
              {t('pipelines.unknownTargets', { names: unknownTargets.join(', ') })}
            </p>
          ) : null}
        </section>
        {def ? (
          <section className="rounded-lg border border-border p-3">
            <h3 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
              {t('pipelines.touches')}
            </h3>
            <ul className="flex flex-col gap-1 text-xs">
              {def.jobs.map((j) => (
                <li key={j.id}>
                  <span className="font-medium">{j.name}</span>
                  <span className="text-muted"> → {j.runsOn.join(', ')}</span>
                  {j.needs.length > 0 ? (
                    <span className="block text-[11px] text-muted">
                      {t('pipelines.after', { jobs: j.needs.join(', ') })}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <section className="rounded-lg border border-border p-3">
          <div className="flex items-center justify-between gap-3">
            <span>
              <span className="block font-medium">{t('pipelines.triggersEnabled')}</span>
              <span className="block text-xs text-muted">
                {hasTriggers ? t('pipelines.triggersHint') : t('pipelines.noTriggers')}
              </span>
            </span>
            <Switch
              checked={triggers}
              onCheckedChange={setTriggers}
              disabled={!hasTriggers}
              data-testid="pipeline-triggers"
              aria-label={t('pipelines.triggersEnabled')}
            />
          </div>
        </section>
        <Button
          onClick={submit}
          disabled={!parsed.ok || !dirty || save.isPending}
          data-testid="pipeline-save"
        >
          {t('pipelines.save')}
        </Button>
      </aside>
    </div>
  )
}

function SecretRow({ pipeline, name }: { pipeline: Pipeline; name: string }): React.JSX.Element {
  const { t } = useTranslation()
  const [value, setValue] = useState('')
  const set = useSetPipelineSecret()
  const saved = pipeline.secretNames.includes(name)
  const apply = (v: string): void =>
    set.mutate(
      { pipelineId: pipeline.id, name, value: v },
      {
        onSuccess: () => {
          setValue('')
          toast.success(v ? t('pipelines.secretSaved') : t('pipelines.secretRemoved'))
        },
        onError: (e) => toast.error(errorText(e))
      }
    )
  return (
    <li className="flex items-center gap-3 border-b border-border px-3 py-2.5 last:border-b-0">
      <KeyRound className="size-4 shrink-0 text-muted" />
      <span className="w-48 truncate font-mono text-[13px]">{name}</span>
      <StatusPill tone={saved ? 'success' : 'warning'}>
        {saved ? t('pipelines.secretSet') : t('pipelines.secretMissing')}
      </StatusPill>
      <Input
        type="password"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={saved ? t('pipelines.secretReplace') : t('pipelines.secretValue')}
        className="ml-auto h-8 max-w-64"
        autoComplete="off"
      />
      <Button size="sm" disabled={!value || set.isPending} onClick={() => apply(value)}>
        {t('pipelines.save')}
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('pipelines.secretRemove')}
        disabled={!saved || set.isPending}
        onClick={() => apply('')}
      >
        <Trash2 />
      </Button>
    </li>
  )
}

function SecretsTab({ pipeline }: { pipeline: Pipeline }): React.JSX.Element {
  const { t } = useTranslation()
  const parsed = parsePipelineYaml(pipeline.yaml)
  const names = [
    ...new Set([...(parsed.ok ? parsed.definition.secrets : []), ...pipeline.secretNames])
  ].sort()
  return (
    <div className="p-4">
      <p className="mb-3 text-xs text-muted">{t('pipelines.secretsHint')}</p>
      {names.length === 0 ? (
        <EmptyState
          icon={KeyRound}
          title={t('pipelines.noSecrets')}
          description={t('pipelines.noSecretsHint')}
        />
      ) : (
        <ul
          className="overflow-hidden rounded-lg border border-border"
          data-testid="pipeline-secrets"
        >
          {names.map((n) => (
            <SecretRow key={n} pipeline={pipeline} name={n} />
          ))}
        </ul>
      )}
    </div>
  )
}

export function PipelinesPage(): React.JSX.Element {
  const { t } = useTranslation()
  usePipelineRunEvents()
  const pipelines = usePipelines()
  const lastRuns = useLastPipelineRuns()
  const run = useRunPipeline()
  const del = useDeletePipeline()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('runs')
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [template, setTemplate] = useState<PipelineTemplateId>('example')
  const [asking, setAsking] = useState<{ pipeline: Pipeline; defs: PipelineInputDef[] } | null>(
    null
  )
  const list = pipelines.data ?? []
  const selected =
    selectedId === NEW ? null : (list.find((p) => p.id === selectedId) ?? list[0] ?? null)
  const creating = selectedId === NEW || (list.length === 0 && selectedId !== null)
  const last = new Map((lastRuns.data ?? []).map((r) => [r.pipelineId, r]))

  const launch = (p: Pipeline, inputs: Record<string, string>): void => {
    run.mutate(
      { id: p.id, inputs },
      {
        onSuccess: () => {
          setAsking(null)
          setTab('runs')
        },
        onError: (e) => toast.error(errorText(e))
      }
    )
  }
  const start = (p: Pipeline): void => {
    const parsed = parsePipelineYaml(p.yaml)
    if (parsed.ok && parsed.definition.inputs.length > 0) {
      setAsking({ pipeline: p, defs: parsed.definition.inputs })
      return
    }
    launch(p, {})
  }
  const createFrom = (id: PipelineTemplateId): void => {
    setTemplate(id)
    setSelectedId(NEW)
    setTab('edit')
  }

  return (
    <section
      className="flex h-full min-h-0"
      aria-label={t('pipelines.title')}
      data-testid="pipelines-page"
    >
      <aside className="flex w-[300px] shrink-0 flex-col border-r border-border bg-surface/60">
        <div className="flex items-center gap-2 border-b border-border p-4">
          <h1 className="text-lg font-semibold">{t('pipelines.title')}</h1>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="xs" variant="secondary" className="ml-auto" data-testid="pipeline-new">
                <Plus /> {t('pipelines.new')}
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-72">
              {(Object.keys(PIPELINE_TEMPLATES) as PipelineTemplateId[]).map((id) => (
                <DropdownMenuItem
                  key={id}
                  onSelect={() => createFrom(id)}
                  data-testid={`pipeline-template-${id}`}
                >
                  <span className="flex flex-col">
                    <span className="text-[13px] font-medium">
                      {t(`pipelines.templates.${id}.title`)}
                    </span>
                    <span className="text-xs text-muted">
                      {t(`pipelines.templates.${id}.hint`)}
                    </span>
                  </span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <ul className="flex-1 overflow-y-auto p-2" data-testid="pipeline-list">
          {list.map((p) => {
            const r = last.get(p.id)
            return (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(p.id)
                    if (tab === 'edit' && selectedId === NEW) setTab('runs')
                  }}
                  className={cn(
                    'flex w-full cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-surface-elevated',
                    !creating && selected?.id === p.id && 'bg-surface-elevated'
                  )}
                >
                  {r ? (
                    <RunStatusIcon status={r.status} />
                  ) : (
                    <Workflow className="size-4 text-muted" />
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{p.name}</span>
                    <span className="block truncate text-[11px] text-muted">
                      {r ? new Date(r.startedAt).toLocaleString() : t('pipelines.neverRun')}
                      {p.triggersEnabled ? ` · ${t('pipelines.auto')}` : ''}
                    </span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {!selected && !creating ? (
          <EmptyState
            icon={Workflow}
            title={t('pipelines.emptyTitle')}
            description={t('pipelines.emptyHint')}
            actionLabel={t('pipelines.new')}
            onAction={() => createFrom('example')}
          />
        ) : (
          <>
            <header className="flex items-center gap-3 border-b border-border px-4 py-3">
              <h2 className="truncate text-base font-semibold">
                {creating ? t('pipelines.newTitle') : selected?.name}
              </h2>
              {!creating && selected ? (
                <div
                  className="ml-4 flex gap-0.5 rounded-lg border border-border bg-background p-0.5"
                  role="tablist"
                >
                  {(['runs', 'edit', 'secrets'] as const).map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={tab === id}
                      onClick={() => setTab(id)}
                      className={cn(
                        'cursor-pointer rounded-md px-3 py-1 text-xs hover:bg-surface-elevated',
                        tab === id && 'bg-surface-elevated font-medium'
                      )}
                    >
                      {t(`pipelines.tabs.${id}`)}
                    </button>
                  ))}
                </div>
              ) : null}
              {!creating && selected ? (
                <div className="ml-auto flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={t('pipelines.delete')}
                    onClick={() => setConfirmDelete(true)}
                  >
                    <Trash2 />
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => start(selected)}
                    disabled={run.isPending || last.get(selected.id)?.status === 'running'}
                    data-testid="pipeline-run"
                  >
                    <Play /> {t('pipelines.run')}
                  </Button>
                </div>
              ) : null}
            </header>
            <div className="min-h-0 flex-1">
              {creating || tab === 'edit' ? (
                <EditTab
                  key={creating ? `${NEW}-${template}` : (selected?.id ?? NEW)}
                  pipeline={creating ? null : selected}
                  template={template}
                  onSaved={(p) => {
                    setSelectedId(p.id)
                    if (creating) setTab(missingSecrets(p).length > 0 ? 'secrets' : 'runs')
                  }}
                />
              ) : tab === 'secrets' && selected ? (
                <SecretsTab pipeline={selected} />
              ) : selected ? (
                <RunsTab pipeline={selected} />
              ) : null}
            </div>
          </>
        )}
      </div>
      {asking ? (
        <RunInputsDialog
          defs={asking.defs}
          pending={run.isPending}
          onClose={() => setAsking(null)}
          onRun={(values) => launch(asking.pipeline, values)}
        />
      ) : null}
      {selected ? (
        <ConfirmDeleteDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title={t('pipelines.deleteTitle', { name: selected.name })}
          description={t('pipelines.deleteHint')}
          onConfirm={() =>
            del.mutate(selected.id, {
              onSuccess: () => {
                setSelectedId(null)
                setConfirmDelete(false)
              }
            })
          }
        />
      ) : null}
    </section>
  )
}
