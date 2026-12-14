import { IpcChannels } from '@shared/ipc'
import { TunnelSpecSchema } from '@shared/types'
import { BrowserWindow, ipcMain } from 'electron'
import { TunnelService } from '../services/tunnel-service'
import { getProtocolManager } from './sessions'

let service: TunnelService | null = null

export function registerTunnelHandlers(): TunnelService {
  const manager = (): ReturnType<typeof getProtocolManager> => getProtocolManager()
  service = new TunnelService({
    target: (id) => manager().openFollowTarget(id),
    prepareVpn: (connection, leaseId) => manager().prepareFollowVpn(connection, leaseId),
    releaseVpn: (leaseId) => manager().releaseFollowVpn(leaseId),
    confirmHostKey: (leaseId, info) => manager().confirmHostKey(leaseId, info),
    onChange: () => {
      for (const win of BrowserWindow.getAllWindows()) {
        if (!win.isDestroyed()) win.webContents.send(IpcChannels.TUNNELS_CHANGED)
      }
    }
  })
  const s = service
  ipcMain.handle(IpcChannels.TUNNELS_LIST, () => s.list())
  ipcMain.handle(IpcChannels.TUNNELS_START, (_event, raw: unknown) =>
    s.start(TunnelSpecSchema.parse(raw))
  )
  ipcMain.handle(IpcChannels.TUNNELS_STOP, (_event, id: unknown) => s.stop(String(id)))
  return s
}

export function stopAllTunnels(): Promise<void> {
  return service?.stopAll() ?? Promise.resolve()
}
