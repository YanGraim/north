import { randomUUID } from 'node:crypto'
import { IpcChannels } from '@shared/ipc'
import type { ContainerLogMessage, ContainerLogsOpenResult } from '@shared/types'
import { ipcMain, MessageChannelMain } from 'electron'
import { ContainerService } from '../containers/container-service'
import { detectEngine } from '../containers/engine-detect'
import { hostOs, nodeDetectDeps, nodeRunner, nodeSpawner } from '../containers/node-process'

let service: ContainerService | null = null
const logStreams = new Map<string, () => void>()

export function registerContainerHandlers(): void {
  const svc = new ContainerService({
    detect: () => detectEngine(nodeDetectDeps()),
    run: nodeRunner,
    spawn: nodeSpawner,
    now: () => Date.now(),
    os: hostOs()
  })
  service = svc

  ipcMain.handle(IpcChannels.CONTAINERS_STATUS, () => svc.status())
  ipcMain.handle(IpcChannels.CONTAINERS_LIST, () => svc.list())
  ipcMain.handle(IpcChannels.CONTAINERS_STATS, () => svc.stats())
  // Inputs are validated by the service (zod) before reaching argv.
  ipcMain.handle(IpcChannels.CONTAINERS_ACT, (_event, input: unknown) =>
    svc.act(input as Parameters<ContainerService['act']>[0])
  )
  ipcMain.handle(IpcChannels.CONTAINERS_SET_MEMORY_LIMIT, (_event, input: unknown) =>
    svc.setMemoryLimit(input as Parameters<ContainerService['setMemoryLimit']>[0])
  )
  ipcMain.handle(IpcChannels.CONTAINERS_REMOVE_STALE, () => svc.removeStale())

  ipcMain.handle(
    IpcChannels.CONTAINERS_LOGS_OPEN,
    (event, containerId: unknown, requestId: unknown): ContainerLogsOpenResult => {
      if (typeof containerId !== 'string' || typeof requestId !== 'string') {
        return { ok: false, code: 'INVALID_INPUT' }
      }
      const { port1, port2 } = new MessageChannelMain()
      const streamId = randomUUID()
      const send = (message: ContainerLogMessage): void => {
        try {
          port1.postMessage(message)
        } catch {
          // port already closed
        }
      }
      const opened = svc.openLogs(containerId, send)
      if (!opened.ok) {
        port1.close()
        return { ok: false, code: opened.code }
      }
      const close = (): void => {
        if (!logStreams.delete(streamId)) return
        opened.value.close()
        port1.close()
      }
      logStreams.set(streamId, close)
      port1.on('close', close)
      port1.start()
      event.sender.once('destroyed', close)
      event.sender.postMessage(IpcChannels.CONTAINERS_LOGS_PORT, { requestId }, [port2])
      return { ok: true, streamId }
    }
  )

  ipcMain.handle(IpcChannels.CONTAINERS_LOGS_CLOSE, (_event, streamId: unknown) => {
    if (typeof streamId === 'string') logStreams.get(streamId)?.()
  })
}

/** Kills every `docker logs -f` child on quit. */
export function disposeContainers(): void {
  for (const close of [...logStreams.values()]) close()
  service?.closeAllLogs()
  service = null
}
