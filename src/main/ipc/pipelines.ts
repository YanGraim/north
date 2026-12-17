import { randomUUID } from 'node:crypto'
import { IpcChannels } from '@shared/ipc'
import {
  ApprovePipelineRunInputSchema,
  type AppVersion,
  type Connection,
  CreateAppVersionInputSchema,
  IdSchema,
  type PipelineActivity,
  type PipelineRunEventPayload,
  RunPipelineInputSchema,
  SavePipelineInputSchema,
  SetPipelineSecretInputSchema
} from '@shared/types'
import { BrowserWindow, ipcMain, Notification } from 'electron'
import { readAppVersion } from '../services/pipelines/app-version-reader'
import type { ConnectionCredentials } from '../services/pipelines/pipeline-auth'
import { PipelineService, resolveTarget } from '../services/pipelines/pipeline-service'
import { remoteExecService } from '../services/workflows/remote-exec-service'
import type { PipelineStore } from '../workspaces/pipeline-store'
import { getProtocolManager } from './sessions'

let service: PipelineService | null = null

/** At most one automatic version read per connection in this window. */
const VERSION_READ_EVERY_MS = 5 * 60_000

const manager = (): ReturnType<typeof getProtocolManager> => getProtocolManager()

async function openTarget(connection: Connection, leaseId: string) {
  const target = await manager().openFollowTarget(connection.id)
  if (!target) throw new Error(`Conexão "${connection.name}" não encontrada`)
  await manager().prepareFollowVpn(target.connection, leaseId)
  return remoteExecService.openSession({
    connection: target.connection,
    resolveSecret: target.resolveSecret,
    verifyHostKey: (info) => manager().confirmHostKey(leaseId, info)
  })
}

/**
 * Reads every watched folder of a connection in one SSH session (behind its
 * VPN) and records the result in the workspace: SQLite, or the North Server
 * for the whole team.
 */
export async function refreshAppVersions(
  store: PipelineStore,
  connection: Connection
): Promise<AppVersion[]> {
  const watched = await store.versions.list(connection.id)
  if (watched.length === 0) return []
  const leaseId = `app-version:${randomUUID()}`
  try {
    const session = await openTarget(connection, leaseId)
    try {
      const out: AppVersion[] = []
      for (const v of watched) {
        const saved = await store.versions.record(v.id, await readAppVersion(session, v.path))
        if (saved) out.push(saved)
      }
      return out
    } finally {
      await session.dispose().catch(() => undefined)
    }
  } finally {
    manager().releaseFollowVpn(leaseId)
  }
}

/**
 * Pipelines follow the active workspace (SQLite or the North Server); runs
 * execute here, and `runs-on` resolves against the workspace's connections,
 * behind the same VPN and host-key checks as a session.
 */
export function registerPipelineHandlers(
  store: () => PipelineStore,
  connections: () => Promise<Connection[]>,
  groupVariables?: (groupId: string) => Promise<Record<string, string>>,
  credentials?: (connectionId: string) => Promise<ConnectionCredentials>
): PipelineService {
  service = new PipelineService({
    store,
    groupVariables,
    credentials,
    targets: {
      connections,
      open: openTarget,
      releaseVpn: (leaseId) => manager().releaseFollowVpn(leaseId)
    },
    // A deploy changes what the servers run: read their versions again.
    afterSuccess: (def, all) => {
      const s = store()
      const ids = new Set<string>()
      for (const job of def.jobs)
        for (const t of job.runsOn) {
          const c = resolveTarget(all, t)
          if (c && !ids.has(c.id)) {
            ids.add(c.id)
            void refreshAppVersions(s, c).catch(() => undefined)
          }
        }
    },
    emit: (runId, pipelineId, event) => {
      const payload: PipelineRunEventPayload = { runId, pipelineId, event }
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) win.webContents.send(IpcChannels.PIPELINES_RUN_EVENT, payload)
      }
    },
    notifyApproval: (name, job, message) => {
      if (!Notification.isSupported()) return
      new Notification({
        title: `${name}: aprovação pendente`,
        body: message || job
      }).show()
    },
    notify: (name, run) => {
      if (!Notification.isSupported()) return
      const ok = run.status === 'success'
      new Notification({
        title: name,
        body: ok
          ? '✓ Pipeline concluído'
          : `✗ Pipeline ${run.status === 'cancelled' ? 'cancelado' : 'falhou'}`
      }).show()
    }
  })
  const s = service
  ipcMain.handle(IpcChannels.PIPELINES_LIST, () => s.list())
  ipcMain.handle(IpcChannels.PIPELINES_SAVE, (_e, raw: unknown) =>
    s.save(SavePipelineInputSchema.parse(raw))
  )
  ipcMain.handle(IpcChannels.PIPELINES_DELETE, (_e, id: unknown) => s.delete(IdSchema.parse(id)))
  ipcMain.handle(IpcChannels.PIPELINES_SET_SECRET, (_e, raw: unknown) =>
    s.setSecret(SetPipelineSecretInputSchema.parse(raw))
  )
  ipcMain.handle(IpcChannels.PIPELINES_RUN, (_e, raw: unknown) => {
    const input = RunPipelineInputSchema.parse(raw)
    return s.start(input.id, 'manual', input.inputs)
  })
  ipcMain.handle(IpcChannels.PIPELINES_APPROVE, (_e, raw: unknown) => {
    const input = ApprovePipelineRunInputSchema.parse(raw)
    return s.approve(input.runId, input.approved, input.value)
  })
  ipcMain.handle(IpcChannels.PIPELINES_CANCEL, (_e, id: unknown) => s.cancel(IdSchema.parse(id)))
  ipcMain.handle(IpcChannels.PIPELINES_RUNS, (_e, id: unknown) =>
    store().listRuns(IdSchema.parse(id))
  )
  ipcMain.handle(IpcChannels.PIPELINES_LAST_RUNS, () => store().lastRuns())
  ipcMain.handle(IpcChannels.PIPELINES_RUN_DETAIL, async (_e, id: unknown) => {
    const detail = await store().runDetail(IdSchema.parse(id))
    return detail ? s.withLive(detail) : null
  })
  ipcMain.handle(IpcChannels.APP_VERSIONS_LIST, (_e, id: unknown) =>
    store().versions.list(id == null ? undefined : IdSchema.parse(id))
  )
  ipcMain.handle(IpcChannels.APP_VERSIONS_ADD, (_e, raw: unknown) =>
    store().versions.create(CreateAppVersionInputSchema.parse(raw))
  )
  ipcMain.handle(IpcChannels.APP_VERSIONS_REMOVE, (_e, id: unknown) =>
    store().versions.delete(IdSchema.parse(id))
  )
  ipcMain.handle(IpcChannels.APP_VERSIONS_REFRESH, async (_e, id: unknown) => {
    const connectionId = IdSchema.parse(id)
    const connection = (await connections()).find((c) => c.id === connectionId)
    if (!connection) throw new Error('Conexão não encontrada')
    return refreshAppVersions(store(), connection)
  })
  ipcMain.handle(IpcChannels.PIPELINES_CONNECTIONS, async () =>
    (await connections())
      .filter((c) => c.protocol === 'ssh')
      .map((c) => ({ id: c.id, name: c.name }))
  )
  // Opening SSH on a server (VPN already up) also reads which version it runs.
  const lastRead = new Map<string, number>()
  manager().onFirstConnected((d) => {
    if (d.protocol !== 'ssh' || !d.connectionId) return
    const id = d.connectionId
    const now = Date.now()
    if (now - (lastRead.get(id) ?? 0) < VERSION_READ_EVERY_MS) return
    lastRead.set(id, now)
    void (async () => {
      const connection = (await connections()).find((c) => c.id === id)
      if (connection) await refreshAppVersions(store(), connection)
    })().catch(() => undefined)
  })
  s.startScheduler()
  return s
}

export function pipelineActivity(): PipelineActivity {
  return service?.activity() ?? { running: 0, activeTriggers: 0 }
}

export function stopPipelines(): Promise<void> {
  service?.stopScheduler()
  return service?.cancelAll() ?? Promise.resolve()
}
