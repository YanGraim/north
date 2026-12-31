import { IpcChannels, type WindowState } from '@shared/ipc'
import type { BrowserWindow } from 'electron'

const controlled = new WeakSet<BrowserWindow>()

/** North draws this window's minimize/maximize/close; keeps the renderer's icon in sync. */
export function enableCustomControls(win: BrowserWindow): void {
  controlled.add(win)
  const notify = (): void => {
    if (!win.isDestroyed()) win.webContents.send(IpcChannels.WINDOW_STATE_CHANGED, windowState(win))
  }
  win.on('maximize', notify)
  win.on('unmaximize', notify)
  win.on('enter-full-screen', notify)
  win.on('leave-full-screen', notify)
}

export function controlledWindow(win: BrowserWindow | null): BrowserWindow | null {
  return win && controlled.has(win) && !win.isDestroyed() ? win : null
}

export function windowState(win: BrowserWindow | null): WindowState {
  if (!controlledWindow(win) || !win) return { customControls: false, maximized: false }
  return { customControls: true, maximized: win.isMaximized() || win.isFullScreen() }
}

export function toggleMaximize(win: BrowserWindow): void {
  if (win.isFullScreen()) win.setFullScreen(false)
  else if (win.isMaximized()) win.unmaximize()
  else win.maximize()
}
