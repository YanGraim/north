import { IpcChannels, type WindowState } from '@shared/ipc'
import { BrowserWindow, ipcMain } from 'electron'
import { controlledWindow, toggleMaximize, windowState } from '../window-controls'

export function registerWindowHandlers(): void {
  const from = (event: Electron.IpcMainInvokeEvent): BrowserWindow | null =>
    controlledWindow(BrowserWindow.fromWebContents(event.sender))

  ipcMain.handle(IpcChannels.WINDOW_GET_STATE, (event): WindowState => windowState(from(event)))
  ipcMain.handle(IpcChannels.WINDOW_MINIMIZE, (event): void => from(event)?.minimize())
  ipcMain.handle(IpcChannels.WINDOW_TOGGLE_MAXIMIZE, (event): void => {
    const win = from(event)
    if (win) toggleMaximize(win)
  })
  // close(), not destroy(): the window's own 'close' handler decides about the tray.
  ipcMain.handle(IpcChannels.WINDOW_CLOSE, (event): void => from(event)?.close())
}
