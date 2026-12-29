import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { IpcChannels, type WestLinkState, type WestRequest } from '@shared/ipc'
import { app, BrowserWindow, dialog, ipcMain } from 'electron'
import { z } from 'zod'
import { focusMainWindow } from '../main-window'
import type { CredentialVault } from '../vault'
import { readAppLocale } from '../window-prefs'
import type { WorkspaceRegistry } from '../workspaces/workspace-registry'
import { createWestCatalog } from './catalog'
import { linkAddress } from './channel'
import { westLinkCopy } from './copy'
import { listenForWest } from './listen'
import { createWestLink, type StoredLink } from './server'

/** An old request must not surprise the person. */
const REQUEST_MS = 60_000

/** macOS only lets an app come to the front when it says that it wants to. */
function comeForward(): void {
  focusMainWindow()
  if (process.platform === 'darwin') app.focus({ steal: true })
}

const FileSchema = z.object({ id: z.uuid(), keyRef: z.string(), createdAt: z.string() })

/**
 * Lets the West IDE list clients and servers, and ask to open one, after the person allows it
 * (ADR 0026). Sessions and workflows always happen here, on the screen of North.
 */
export function registerWestLink(registry: WorkspaceRegistry, vault: CredentialVault): void {
  const file = join(app.getPath('userData'), 'west-link.json')
  /** Without a keyring (some Linux), the link lasts until North closes. */
  let unsaved: StoredLink | null = null

  const readFile = (): z.infer<typeof FileSchema> | null => {
    try {
      return FileSchema.parse(JSON.parse(readFileSync(file, 'utf8')))
    } catch {
      return null
    }
  }
  const remove = (): void => {
    unsaved = null
    const saved = readFile()
    rmSync(file, { force: true })
    if (saved) vault.deleteSecret(saved.keyRef)
  }
  const read = (): StoredLink | null => {
    if (unsaved) return unsaved
    const saved = readFile()
    if (!saved) return null
    try {
      return { id: saved.id, key: vault.resolveSecret(saved.keyRef), createdAt: saved.createdAt }
    } catch {
      // The system no longer opens the key. Without a link, West asks the person to connect again.
      remove()
      return null
    }
  }
  const save = (link: StoredLink): void => {
    remove()
    if (!vault.isEncryptionAvailable()) {
      unsaved = link
      return
    }
    const { id, key, createdAt } = link
    writeFileSync(file, `${JSON.stringify({ id, keyRef: vault.setSecret(key), createdAt })}\n`)
  }

  ipcMain.handle(IpcChannels.WEST_LINK_GET, (): WestLinkState => {
    return { since: (unsaved ?? readFile())?.createdAt ?? null }
  })
  ipcMain.handle(IpcChannels.WEST_LINK_REMOVE, (): WestLinkState => {
    remove()
    return { since: null }
  })

  // The window may still be opening, so it takes the request when it is ready.
  let waiting: { request: WestRequest; until: number } | null = null
  const take = (): WestRequest | null => {
    const found = waiting && waiting.until > Date.now() ? waiting.request : null
    waiting = null
    return found
  }
  ipcMain.handle(IpcChannels.WEST_LINK_TAKE, take)
  const request = (next: WestRequest): boolean => {
    if (waiting && waiting.until > Date.now()) return false
    waiting = { request: next, until: Date.now() + REQUEST_MS }
    comeForward()
    for (const window of BrowserWindow.getAllWindows()) {
      window.webContents.send(IpcChannels.WEST_LINK_REQUESTED)
    }
    return true
  }

  const server = createWestLink({
    read,
    save,
    remove,
    catalog: createWestCatalog(registry),
    request,
    confirm: async (code, signal) => {
      comeForward()
      const copy = westLinkCopy(readAppLocale(app.getPath('userData')), code)
      const { response } = await dialog.showMessageBox({
        type: 'question',
        title: 'North',
        message: copy.message,
        detail: copy.detail,
        buttons: [copy.refuse, copy.allow],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
        signal
      })
      return response === 1
    }
  })
  const report = (error: unknown): void => console.error('[west-link]', error)
  void listenForWest(server, linkAddress(app.isPackaged))
    .then(() => server.on('error', report))
    .catch(report)
  app.on('will-quit', () => server.close())
}
