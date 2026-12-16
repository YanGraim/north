import os from 'node:os'
import { IpcChannels } from '@shared/ipc'
import {
  ApprovePipelineRunInputSchema,
  type Connection,
  IdSchema,
  type PipelineActivity,
  type PipelineRunEventPayload,
  RunPipelineInputSchema,
  SavePipelineInputSchema,
  SetPipelineSecretInputSchema
} from '@shared/types'
import { BrowserWindow, ipcMain, Notification } from 'electron'
import type { PipelinesRepository } from '../repositories/pipelines-repository'
import { PipelineService } from '../services/pipelines/pipeline-service'
import { remoteExecService } from '../services/workflows/remote-exec-service'
import type { CredentialVault } from '../vault/credential-vault'
import { getProtocolManager } from './sessions'

let service: PipelineService | null = null

/** Who clicked Run: this computer's user (the North Server will use the signed-in account). */
function actorName(): string | null {
  try {
    return os.userInfo().username || null
  } catch {
    return null
  }
}

/**
 * Pipelines live on this computer; `runs-on` resolves against the active
 * workspace's connections, behind the same VPN and host-key checks as a session.
 */
export function registerPipelineHandlers(
  repo: PipelinesRepository,
  vault: CredentialVault,
  connections: () => Promise<Connection[]>
): PipelineService {
  const manager = (): ReturnType<typeof getProtocolManager> => getProtocolManager()
  service = new PipelineService({
    repo,
    vault,
    targets: {
      connections,
      open: async (connection, leaseId) => {
        const target = await manager().openFollowTarget(connection.id)
        if (!target) throw new Error(`Conexão "${connection.name}" não encontrada`)
        await manager().prepareFollowVpn(target.connection, leaseId)
        return remoteExecService.openSession({
          connection: target.connection,
          resolveSecret: target.resolveSecret,
          verifyHostKey: (info) => manager().confirmHostKey(leaseId, info)
        })
      },
      releaseVpn: (leaseId) => manager().releaseFollowVpn(leaseId)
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
    return s.start(input.id, 'manual', input.inputs, actorName())
  })
  ipcMain.handle(IpcChannels.PIPELINES_APPROVE, (_e, raw: unknown) => {
    const input = ApprovePipelineRunInputSchema.parse(raw)
    return s.approve(input.runId, input.approved, input.value)
  })
  ipcMain.handle(IpcChannels.PIPELINES_CANCEL, (_e, id: unknown) => s.cancel(IdSchema.parse(id)))
  ipcMain.handle(IpcChannels.PIPELINES_RUNS, (_e, id: unknown) => repo.listRuns(IdSchema.parse(id)))
  ipcMain.handle(IpcChannels.PIPELINES_LAST_RUNS, () => repo.lastRuns())
  ipcMain.handle(IpcChannels.PIPELINES_RUN_DETAIL, (_e, id: unknown) => {
    const detail = repo.runDetail(IdSchema.parse(id))
    const live = detail ? s.currentRun(detail.id) : null
    return detail && live ? { ...detail, pendingApproval: live.pendingApproval } : detail
  })
  ipcMain.handle(IpcChannels.PIPELINES_CONNECTIONS, async () =>
    (await connections())
      .filter((c) => c.protocol === 'ssh')
      .map((c) => ({ id: c.id, name: c.name }))
  )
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
