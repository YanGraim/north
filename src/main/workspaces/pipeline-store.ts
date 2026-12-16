import os from 'node:os'
import type {
  AppVersion,
  AppVersionReading,
  CreateAppVersionInput,
  Pipeline,
  PipelineDefinition,
  PipelineRun,
  PipelineRunDetail,
  PipelineRunStatus,
  PipelineRunStep,
  PipelineTrigger
} from '@shared/types'
import type { PipelinesRepository } from '../repositories/pipelines-repository'
import type { CredentialVault } from '../vault/credential-vault'
import type { OrganizationClient } from './organization-client'

/**
 * Pipelines of a workspace (REC-029). SQLite + the vault for the personal
 * one; the North Server for an organization, which keeps the YAML, the
 * sealed secrets, every run and who ran it. Runs execute on this computer
 * in both cases, through this person's VPN and connections.
 */
export interface PipelineStore {
  readonly kind: 'local' | 'remote'
  list(): Promise<Pipeline[]>
  get(id: string): Promise<Pipeline | null>
  save(input: {
    id?: string
    name: string
    yaml: string
    triggersEnabled: boolean
  }): Promise<Pipeline>
  delete(id: string): Promise<boolean>
  /** Empty value removes it. */
  setSecret(pipelineId: string, name: string, value: string): Promise<void>
  /** Values of the named secrets that are set; missing ones are left out. */
  resolveSecrets(pipelineId: string, names: string[]): Promise<Record<string, string>>
  /** Moves the polled branch head; only the caller that moved it gets `advanced`. */
  advancePoll(
    pipelineId: string,
    commit: string
  ): Promise<{ previous: string | null; advanced: boolean }>
  /** True for the one desktop that takes a schedule slot. */
  claim(pipelineId: string, slot: string): Promise<boolean>
  createRun(
    pipelineId: string,
    trigger: PipelineTrigger,
    def: PipelineDefinition,
    steps: PipelineRunStep[],
    inputs: Record<string, string>,
    /** Commit author for poll runs; manual runs are signed by who is signed in. */
    author: string | null
  ): Promise<PipelineRun>
  saveSteps(runId: string, steps: PipelineRunStep[]): Promise<void>
  finishRun(
    runId: string,
    status: PipelineRunStatus,
    error: string | null
  ): Promise<PipelineRun | null>
  getRun(id: string): Promise<PipelineRun | null>
  listRuns(pipelineId: string): Promise<PipelineRun[]>
  lastRuns(): Promise<PipelineRun[]>
  runDetail(id: string): Promise<PipelineRunDetail | null>
  versions: {
    list(connectionId?: string): Promise<AppVersion[]>
    create(input: CreateAppVersionInput): Promise<AppVersion>
    record(id: string, reading: AppVersionReading): Promise<AppVersion | null>
    delete(id: string): Promise<boolean>
  }
}

/** This computer's user, for the personal workspace (an organization signs with the account). */
export function localUserName(): string | null {
  try {
    return os.userInfo().username || null
  } catch {
    return null
  }
}

export function localPipelineStore(
  repo: PipelinesRepository,
  vault: Pick<CredentialVault, 'setSecret' | 'deleteSecret' | 'resolveSecret' | 'hasSecret'>
): PipelineStore {
  repo.closeOrphanRuns()
  return {
    kind: 'local',
    list: async () => repo.list(),
    get: async (id) => repo.get(id),
    save: async (input) => repo.save(input),
    delete: async (id) => {
      for (const ref of Object.values(repo.secretRefs(id))) vault.deleteSecret(ref)
      return repo.delete(id)
    },
    setSecret: async (pipelineId, name, value) => {
      const refs = { ...repo.secretRefs(pipelineId) }
      const existing = refs[name]
      if (value === '') {
        if (existing) vault.deleteSecret(existing)
        delete refs[name]
      } else {
        refs[name] = vault.setSecret(value, existing ?? null)
      }
      repo.setSecretRefs(pipelineId, refs)
    },
    resolveSecrets: async (pipelineId, names) => {
      const refs = repo.secretRefs(pipelineId)
      const out: Record<string, string> = {}
      for (const name of names) {
        const ref = refs[name]
        if (ref && vault.hasSecret(ref)) out[name] = vault.resolveSecret(ref)
      }
      return out
    },
    advancePoll: async (pipelineId, commit) => {
      const previous = repo.pollCommit(pipelineId)
      if (previous === commit) return { previous, advanced: false }
      repo.setPollCommit(pipelineId, commit)
      return { previous, advanced: true }
    },
    claim: async () => true,
    createRun: async (pipelineId, trigger, def, steps, inputs, author) =>
      repo.createRun(
        pipelineId,
        trigger,
        def,
        steps,
        inputs,
        trigger === 'manual' ? localUserName() : author
      ),
    saveSteps: async (runId, steps) => {
      for (const s of steps) repo.saveStep(runId, s)
    },
    finishRun: async (runId, status, error) => repo.finishRun(runId, status, error),
    getRun: async (id) => repo.getRun(id),
    listRuns: async (pipelineId) => repo.listRuns(pipelineId),
    lastRuns: async () => repo.lastRuns(),
    runDetail: async (id) => repo.runDetail(id),
    versions: {
      list: async (connectionId) => repo.listVersions(connectionId),
      create: async (input) => repo.createVersion(input),
      record: async (id, reading) => repo.recordVersion(id, reading, localUserName()),
      delete: async (id) => repo.deleteVersion(id)
    }
  }
}

const v1 = '/api/v1'

export class RemotePipelineStore implements PipelineStore {
  readonly kind = 'remote' as const
  constructor(private readonly api: OrganizationClient) {}

  private async orNull<T>(call: Promise<T>): Promise<T | null> {
    try {
      return await call
    } catch (error) {
      if ((error as { status?: number }).status === 404) return null
      throw error
    }
  }

  list = () => this.api.request<Pipeline[]>('GET', `${v1}/pipelines`)
  get = (id: string) => this.orNull(this.api.request<Pipeline>('GET', `${v1}/pipelines/${id}`))
  save = (input: { id?: string; name: string; yaml: string; triggersEnabled: boolean }) => {
    const body = { name: input.name, yaml: input.yaml, triggersEnabled: input.triggersEnabled }
    return input.id
      ? this.api.request<Pipeline>('PATCH', `${v1}/pipelines/${input.id}`, body)
      : this.api.request<Pipeline>('POST', `${v1}/pipelines`, body)
  }
  delete = async (id: string) =>
    (await this.orNull(this.api.request('DELETE', `${v1}/pipelines/${id}`).then(() => true))) ??
    false
  setSecret = async (pipelineId: string, name: string, value: string) => {
    await this.api.request(
      'PUT',
      `${v1}/pipelines/${pipelineId}/secrets/${encodeURIComponent(name)}`,
      { value }
    )
  }
  resolveSecrets = async (pipelineId: string, names: string[]) => {
    if (names.length === 0) return {}
    const res = await this.api.request<{ values: Record<string, string> }>(
      'POST',
      `${v1}/pipelines/${pipelineId}/secrets/resolve`,
      { names }
    )
    return res.values
  }
  advancePoll = (pipelineId: string, commit: string) =>
    this.api.request<{ previous: string | null; advanced: boolean }>(
      'POST',
      `${v1}/pipelines/${pipelineId}/poll`,
      { commit }
    )
  claim = async (pipelineId: string, slot: string) =>
    (
      await this.api.request<{ claimed: boolean }>('POST', `${v1}/pipelines/${pipelineId}/claims`, {
        slot
      })
    ).claimed
  createRun = (
    pipelineId: string,
    trigger: PipelineTrigger,
    def: PipelineDefinition,
    steps: PipelineRunStep[],
    inputs: Record<string, string>,
    author: string | null
  ) =>
    this.api.request<PipelineRun>('POST', `${v1}/pipeline-runs`, {
      pipelineId,
      trigger,
      definition: def,
      inputs,
      steps,
      actor: author
    })
  saveSteps = async (runId: string, steps: PipelineRunStep[]) => {
    if (steps.length === 0) return
    await this.api.request('PUT', `${v1}/pipeline-runs/${runId}/steps`, { steps })
  }
  finishRun = (runId: string, status: PipelineRunStatus, error: string | null) =>
    this.orNull(
      this.api.request<PipelineRun>('POST', `${v1}/pipeline-runs/${runId}/finish`, {
        status,
        error
      })
    )
  getRun = async (id: string) => {
    const d = await this.runDetail(id)
    if (!d) return null
    const { definition: _d, steps: _s, ...run } = d
    return run
  }
  listRuns = (pipelineId: string) =>
    this.api.request<PipelineRun[]>('GET', `${v1}/pipelines/${pipelineId}/runs`)
  lastRuns = () => this.api.request<PipelineRun[]>('GET', `${v1}/pipeline-runs/last`)
  runDetail = (id: string) =>
    this.orNull(this.api.request<PipelineRunDetail>('GET', `${v1}/pipeline-runs/${id}`))

  readonly versions: PipelineStore['versions'] = {
    list: (connectionId) =>
      this.api.request<AppVersion[]>(
        'GET',
        `${v1}/app-versions${connectionId ? `?connectionId=${encodeURIComponent(connectionId)}` : ''}`
      ),
    create: (input) => this.api.request<AppVersion>('POST', `${v1}/app-versions`, input),
    record: (id, reading) =>
      this.orNull(this.api.request<AppVersion>('PUT', `${v1}/app-versions/${id}/reading`, reading)),
    delete: async (id) =>
      (await this.orNull(
        this.api.request('DELETE', `${v1}/app-versions/${id}`).then(() => true)
      )) ?? false
  }
}
