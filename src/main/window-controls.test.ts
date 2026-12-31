import { EventEmitter } from 'node:events'
import { IpcChannels } from '@shared/ipc'
import type { BrowserWindow } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import {
  controlledWindow,
  enableCustomControls,
  toggleMaximize,
  windowState
} from './window-controls'

function fakeWindow() {
  const state = { maximized: false, fullScreen: false }
  const send = vi.fn()
  const win = Object.assign(new EventEmitter(), {
    webContents: { send },
    isDestroyed: () => false,
    isMaximized: () => state.maximized,
    isFullScreen: () => state.fullScreen,
    setFullScreen: (on: boolean) => {
      state.fullScreen = on
      win.emit(on ? 'enter-full-screen' : 'leave-full-screen')
    },
    maximize: () => {
      state.maximized = true
      win.emit('maximize')
    },
    unmaximize: () => {
      state.maximized = false
      win.emit('unmaximize')
    }
  })
  return { win: win as unknown as BrowserWindow, send }
}

describe('window controls', () => {
  it('leaves windows with a system frame alone', () => {
    const { win } = fakeWindow()
    expect(controlledWindow(win)).toBeNull()
    expect(windowState(win)).toEqual({ customControls: false, maximized: false })
    expect(windowState(null)).toEqual({ customControls: false, maximized: false })
  })

  it('toggles maximize and tells the renderer', () => {
    const { win, send } = fakeWindow()
    enableCustomControls(win)
    toggleMaximize(win)
    expect(send).toHaveBeenLastCalledWith(IpcChannels.WINDOW_STATE_CHANGED, {
      customControls: true,
      maximized: true
    })
    toggleMaximize(win)
    expect(windowState(win).maximized).toBe(false)
  })

  it('leaves full screen instead of maximizing', () => {
    const { win } = fakeWindow()
    enableCustomControls(win)
    win.setFullScreen(true)
    expect(windowState(win).maximized).toBe(true)
    toggleMaximize(win)
    expect(win.isFullScreen()).toBe(false)
    expect(win.isMaximized()).toBe(false)
  })
})
