import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { NATIVE_CHROME, TITLEBAR_OVERLAY_HEIGHT } from '@shared/lib/theme'
import { app, BrowserWindow, dialog, Notification, net, shell, type Tray } from 'electron'
import icon from '../../resources/icon.png?asset'
import { isQuitting, markQuitting } from './app-quit'
import { pipelineQuitCopy, shouldHideOnClose, trayHintCopy } from './close-to-tray'
import { closeDatabase } from './database'
import { registerIpcHandlers } from './ipc/handlers'
import { disposeLogFollows } from './ipc/log-follows'
import { pipelineActivity, stopPipelines } from './ipc/pipelines'
import { disposeProtocolManager } from './ipc/sessions'
import { stopAllTunnels } from './ipc/tunnels'
import { disposeVpn, hasActiveVpnTunnels, hasVpnProfiles } from './ipc/vpn'
import { closeAllLogFollowWindows } from './log-follow-windows'
import { setMainWindowFocuser } from './main-window'
import { setTeleportProvider } from './protocols/ssh-auth'
import { createTray } from './tray'
import {
  pinCloseToTrayOn,
  readAppLocale,
  readNativeTitleBar,
  readWindowPrefs
} from './window-prefs'
import { markTitleBarOverlay } from './window-theme'

// Must run before any app.getPath('userData') / DB access so paths match productName.
app.setName('North')

// Dev shares userData with the installed app (database, vault). Chromium's disk
// and GPU caches in that folder cannot be open in both processes: the dev window
// stays blank and logs "Acesso negado" (0x5) while the installed North is running.
if (!app.isPackaged) {
  const sessionDev = join(app.getPath('userData'), 'session-dev')
  mkdirSync(sessionDev, { recursive: true })
  app.setPath('sessionData', sessionDev)
  app.commandLine.appendSwitch('disable-gpu-shader-disk-cache')
}

const isDev = !app.isPackaged

let mainWindow: BrowserWindow | null = null
// kept here: a Tray that's garbage-collected disappears from the menu bar
let tray: Tray | null = null

/** Brings the window back from the tray (or creates it again on macOS). */
function showWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

/** First time the window goes to the tray: say North is still running there. */
function hintTray(): void {
  const flag = join(app.getPath('userData'), 'tray-hint-shown')
  if (existsSync(flag)) return
  writeFileSync(flag, '')
  if (!Notification.isSupported()) return
  const hint = trayHintCopy(readAppLocale(app.getPath('userData')), process.platform)
  new Notification(hint).show()
}

function createWindow(): void {
  const isMac = process.platform === 'darwin'
  const nativeFrame = process.platform === 'linux' && readNativeTitleBar(app.getPath('userData'))
  const window = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    show: false,
    autoHideMenuBar: true,
    ...(nativeFrame
      ? {}
      : isMac
        ? {
            titleBarStyle: 'hiddenInset' as const,
            trafficLightPosition: { x: 16, y: 16 }
          }
        : {
            titleBarStyle: 'hidden' as const,
            titleBarOverlay: {
              color: NATIVE_CHROME.dark.overlayColor,
              symbolColor: NATIVE_CHROME.dark.overlaySymbol,
              height: TITLEBAR_OVERLAY_HEIGHT
            }
          }),
    backgroundColor: NATIVE_CHROME.dark.background,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  mainWindow = window
  if (process.platform !== 'darwin') markTitleBarOverlay(window)

  window.on('ready-to-show', () => {
    window.show()
  })

  // Hide keeps North (and its tunnels) running in the tray. A saved VPN always hides.
  window.on('close', (event) => {
    if (isQuitting()) return
    const userData = app.getPath('userData')
    const vpn = hasVpnProfiles()
    if (vpn) pinCloseToTrayOn(userData)
    if (
      shouldHideOnClose({
        quitting: false,
        hasVpnProfiles: vpn,
        closeToTray: readWindowPrefs(userData).closeToTray,
        hasPipelineActivity: hasPipelineActivity()
      })
    ) {
      event.preventDefault()
      window.hide()
      hintTray()
      return
    }
    // Auxiliary log windows must not keep the process alive after this one closes.
    if (process.platform !== 'darwin') closeAllLogFollowWindows()
  })

  window.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (isDev && process.env.ELECTRON_RENDERER_URL) {
    window.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// one North: opening it again (shortcut, Dock, Start menu) brings back the one in the tray.
// Packaged only: the lock is per userData dir, which dev shares with the installed app
// (dev keeps its own north-dev.db), so `npm run dev` must not hand over to it.
const singleInstance = !app.isPackaged || app.requestSingleInstanceLock()
if (!singleInstance) {
  app.quit()
} else {
  app.on('second-instance', () => showWindow())
}

setMainWindowFocuser(showWindow)

app.whenReady().then(() => {
  // the second copy only hands over to the first (second-instance) and quits
  if (!singleInstance) return
  if (process.platform === 'win32') {
    app.setAppUserModelId('app.north.desktop')
  }

  // Teleport (IDEIA-028): the installed tsh, one TELEPORT_HOME per proxy under userData.
  setTeleportProvider({
    dataDir: app.getPath('userData'),
    fetch: (url, init) => net.fetch(url, init),
    openLoginUrl: (url) => {
      // only tsh's local callback page; never anything else from its output
      if (/^http:\/\/(127\.0\.0\.1|localhost):\d+\//.test(url)) void shell.openExternal(url)
    }
  })
  // An AppImage can be anywhere: this is how West finds North (ADR 0026).
  if (process.env.APPIMAGE) {
    writeFile(join(app.getPath('userData'), 'app-path'), process.env.APPIMAGE).catch(console.error)
  }
  registerIpcHandlers()
  createWindow()
  tray = createTray({ open: showWindow, quit: () => app.quit() })

  app.on('activate', () => showWindow())
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

let vpnShutdownDone = false
let pipelineQuitConfirmed = false

function hasPipelineActivity(): boolean {
  const a = pipelineActivity()
  return a.running > 0 || a.activeTriggers > 0
}

app.on('before-quit', (event) => {
  // Pipelines only fire while North is open (ADR 0024): say so before quitting.
  if (!pipelineQuitConfirmed) {
    const copy = pipelineQuitCopy(readAppLocale(app.getPath('userData')), pipelineActivity())
    if (copy) {
      const choice = dialog.showMessageBoxSync({
        type: 'warning',
        message: copy.title,
        detail: copy.detail,
        buttons: [copy.quit, copy.stay],
        defaultId: 1,
        cancelId: 1
      })
      if (choice !== 0) {
        event.preventDefault()
        return
      }
    }
    pipelineQuitConfirmed = true
  }
  markQuitting()
  // Tunnels run as root — hold the quit until they're stopped over management,
  // otherwise they'd outlive North (boot cleanup is only the fallback).
  if (!vpnShutdownDone && hasActiveVpnTunnels()) {
    event.preventDefault()
    vpnShutdownDone = true
    void disposeVpn().finally(() => app.quit())
    return
  }
  void Promise.all([
    stopPipelines(),
    disposeProtocolManager(),
    disposeLogFollows(),
    stopAllTunnels()
  ]).finally(() => {
    closeDatabase()
  })
})

app.on('will-quit', () => {
  tray?.destroy()
  tray = null
})
