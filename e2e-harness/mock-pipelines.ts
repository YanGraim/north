import { initialSteps } from '../src/main/services/pipelines/pipeline-runner'
import { parsePipelineYaml } from '../src/shared/lib/pipeline-yaml'
import type {
  AppVersion,
  CreateAppVersionInput,
  Pipeline,
  PipelineRun,
  PipelineRunDetail,
  PipelineRunEventPayload,
  SavePipelineInput,
  SetPipelineSecretInput
} from '../src/shared/types'

const DEPLOY_YAML = `name: Deploy WMS
on:
  manual: true
  schedule:
    - cron: "0 3 * * 1-5"
env:
  APP_DIR: /opt/wms
jobs:
  build:
    name: Build
    runs-on: Servidor web
    steps:
      - name: Atualizar código
        run: cd $APP_DIR && git pull
      - name: Instalar e compilar
        run: npm ci && npm run build
  deploy:
    name: Deploy
    needs: build
    runs-on: [Servidor web]
    steps:
      - name: Reiniciar serviço
        run: echo \${{ secrets.DEPLOY_TOKEN }} && sudo systemctl restart wms
`

/** In-memory pipelines with a fake run that streams logs (e2e harness only). */
export function mockPipelines(connectionNames: () => Array<{ id: string; name: string }>) {
  const now = new Date().toISOString()
  const pipelines: Pipeline[] = [
    {
      id: 'c9000000-0000-4000-8000-000000000001',
      name: 'Deploy WMS',
      yaml: DEPLOY_YAML,
      triggersEnabled: false,
      secretNames: ['DEPLOY_TOKEN'],
      createdAt: now,
      updatedAt: now
    }
  ]
  const runs: PipelineRunDetail[] = []
  const listeners = new Set<(p: PipelineRunEventPayload) => void>()
  const emit = (p: PipelineRunEventPayload): void => {
    for (const l of listeners) l(p)
  }
  const strip = ({ definition: _d, steps: _s, ...run }: PipelineRunDetail): PipelineRun => run
  let seq = 0
  return {
    list: async () => pipelines.map((p) => ({ ...p })),
    save: async (input: SavePipelineInput) => {
      const r = parsePipelineYaml(input.yaml)
      if (!r.ok) throw new Error(r.issues[0]?.message ?? 'invalid')
      const at = new Date().toISOString()
      const existing = pipelines.find((p) => p.id === input.id)
      if (existing) {
        Object.assign(existing, {
          yaml: input.yaml,
          name: r.definition.name,
          triggersEnabled: input.triggersEnabled,
          updatedAt: at
        })
        return { ...existing }
      }
      const p: Pipeline = {
        id: `c9000000-0000-4000-8000-${String(++seq + 100).padStart(12, '0')}`,
        name: r.definition.name,
        yaml: input.yaml,
        triggersEnabled: input.triggersEnabled,
        secretNames: [],
        createdAt: at,
        updatedAt: at
      }
      pipelines.push(p)
      return { ...p }
    },
    delete: async (id: string) => {
      const i = pipelines.findIndex((p) => p.id === id)
      if (i >= 0) pipelines.splice(i, 1)
      return i >= 0
    },
    setSecret: async (input: SetPipelineSecretInput) => {
      const p = pipelines.find((x) => x.id === input.pipelineId)
      if (!p) throw new Error('not found')
      p.secretNames = input.value
        ? [...new Set([...p.secretNames, input.name])].sort()
        : p.secretNames.filter((n) => n !== input.name)
      return { ...p }
    },
    run: async ({ id, inputs }: { id: string; inputs: Record<string, string> }) => {
      const p = pipelines.find((x) => x.id === id)
      const r = p ? parsePipelineYaml(p.yaml) : null
      if (!p || !r?.ok) throw new Error('not found')
      const detail: PipelineRunDetail = {
        id: `c9100000-0000-4000-8000-${String(++seq).padStart(12, '0')}`,
        pipelineId: id,
        trigger: 'manual',
        status: 'running',
        startedAt: new Date().toISOString(),
        finishedAt: null,
        error: null,
        inputs,
        pendingApproval: null,
        actor: 'e2e-user',
        definition: r.definition,
        steps: initialSteps(r.definition)
      }
      runs.unshift(detail)
      const base = { runId: detail.id, pipelineId: id }
      emit({ ...base, event: { type: 'run', run: strip(detail) } })
      let i = 0
      const tick = (): void => {
        const step = detail.steps[i]
        if (!step) {
          detail.status = 'success'
          detail.finishedAt = new Date().toISOString()
          emit({ ...base, event: { type: 'run', run: strip(detail) } })
          return
        }
        step.status = 'running'
        step.startedAt = new Date().toISOString()
        const { log: _log, ...running } = step
        emit({ ...base, event: { type: 'step', step: running } })
        const line = `$ ${step.name}\n${step.name.includes('Reiniciar') ? 'token=***\n' : 'ok\n'}`
        step.log += line
        emit({ ...base, event: { type: 'log', key: step.key, chunk: line } })
        setTimeout(() => {
          step.status = 'success'
          step.exitCode = 0
          step.finishedAt = new Date().toISOString()
          const { log: _l, ...rest } = step
          emit({ ...base, event: { type: 'step', step: rest } })
          i++
          tick()
        }, 400)
      }
      setTimeout(tick, 200)
      return strip(detail)
    },
    cancel: async () => true,
    approve: async () => true,
    runs: async (pipelineId: string) => runs.filter((r) => r.pipelineId === pipelineId).map(strip),
    lastRuns: async () => {
      const seen = new Set<string>()
      return runs.filter((r) => !seen.has(r.pipelineId) && seen.add(r.pipelineId)).map(strip)
    },
    runDetail: async (runId: string) => {
      const r = runs.find((x) => x.id === runId)
      return r ? structuredClone(r) : null
    },
    connections: async () => connectionNames(),
    onRunEvent: (listener: (p: PipelineRunEventPayload) => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}

/** Watched git folders; refresh pretends the server is on release-4-12-007. */
export function mockAppVersions() {
  let versions: AppVersion[] = []
  return {
    list: async (connectionId?: string) =>
      versions.filter((v) => !connectionId || v.connectionId === connectionId),
    add: async (input: CreateAppVersionInput) => {
      const v: AppVersion = {
        id: crypto.randomUUID(),
        ...input,
        ref: null,
        sha: null,
        branch: null,
        error: null,
        checkedAt: null,
        checkedBy: null
      }
      versions = [...versions, v]
      return v
    },
    remove: async (id: string) => {
      const before = versions.length
      versions = versions.filter((v) => v.id !== id)
      return versions.length < before
    },
    refresh: async (connectionId: string) => {
      versions = versions.map((v) =>
        v.connectionId === connectionId
          ? {
              ...v,
              ref: 'release-4-12-007',
              sha: 'a1b2c3d',
              branch: null,
              error: null,
              checkedAt: new Date().toISOString(),
              checkedBy: 'e2e-user'
            }
          : v
      )
      return versions.filter((v) => v.connectionId === connectionId)
    }
  }
}
