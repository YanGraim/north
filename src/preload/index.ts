import { IpcChannels, type NorthApi, type WindowState } from '@shared/ipc'
import type { FsEditNotice } from '@shared/lib/remote-edit'
import type {
  FsCancelInput,
  FsDownloadInput,
  FsListInput,
  FsPathInput,
  FsRenameInput,
  FsUploadInput,
  HostKeyPrompt,
  HostKeyResponse,
  LocalFsPathInput,
  LocalFsRenameInput,
  SessionDescriptor,
  SessionPortMessage,
  TransferProgress
} from '@shared/protocols'
import type {
  AppIdentity,
  ConnectionHealthStatus,
  ContainerLogMessage,
  ContainerLogsOpenResult,
  LogFollowChunk,
  LogFollowSnapshot,
  LogFollowStartInput,
  PipelineRunEventPayload,
  UpdateStatus,
  VpnState,
  WorkspaceEvent
} from '@shared/types'
import { contextBridge, ipcRenderer, webUtils } from 'electron'

function waitForSessionPort(requestId: string, onPort: (port: MessagePort) => void): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timeout = setTimeout(() => {
      ipcRenderer.removeListener(IpcChannels.SESSIONS_PORT, onPortMessage)
      reject(new Error('Timeout waiting for session MessagePort'))
    }, 60_000)

    function onPortMessage(event: Electron.IpcRendererEvent, payload: { requestId: string }): void {
      if (payload.requestId !== requestId) return
      clearTimeout(timeout)
      ipcRenderer.removeListener(IpcChannels.SESSIONS_PORT, onPortMessage)
      const port = event.ports[0]
      if (!port) {
        reject(new Error('Session MessagePort missing'))
        return
      }
      // Deliver as callback argument so contextBridge transfers a live MessagePort.
      onPort(port)
      resolve()
    }

    ipcRenderer.on(IpcChannels.SESSIONS_PORT, onPortMessage)
  })
}

function openSession(
  connectionId: string,
  onPort: (port: MessagePort) => void,
  as?: 'sftp'
): Promise<SessionDescriptor> {
  const requestId = crypto.randomUUID()
  const portPromise = waitForSessionPort(requestId, onPort)

  return Promise.all([
    ipcRenderer.invoke(
      IpcChannels.SESSIONS_OPEN,
      connectionId,
      requestId,
      as
    ) as Promise<SessionDescriptor>,
    portPromise
  ]).then(([session]) => session)
}

function openLocalSession(onPort: (port: MessagePort) => void): Promise<SessionDescriptor> {
  const requestId = crypto.randomUUID()
  const portPromise = waitForSessionPort(requestId, onPort)

  return Promise.all([
    ipcRenderer.invoke(IpcChannels.SESSIONS_OPEN_LOCAL, requestId) as Promise<SessionDescriptor>,
    portPromise
  ]).then(([session]) => session)
}

function openAgentWorkspaceSession(
  workspaceId: string,
  onPort: (port: MessagePort) => void
): Promise<SessionDescriptor> {
  const requestId = crypto.randomUUID()
  const portPromise = waitForSessionPort(requestId, onPort)

  return Promise.all([
    ipcRenderer.invoke(
      IpcChannels.SESSIONS_OPEN_AGENT_WORKSPACE,
      workspaceId,
      requestId
    ) as Promise<SessionDescriptor>,
    portPromise
  ]).then(([session]) => session)
}

/** Opens a container log stream and wires its dedicated MessagePort to `onMessage`. */
function openContainerLogs(
  containerId: string,
  onMessage: (message: ContainerLogMessage) => void
): ReturnType<NorthApi['containers']['openLogs']> {
  const requestId = crypto.randomUUID()
  let port: MessagePort | null = null
  let resolvePort: (port: MessagePort) => void = () => {}
  const portReady = new Promise<MessagePort>((resolve) => {
    resolvePort = resolve
  })
  const onPort = (event: Electron.IpcRendererEvent, payload: { requestId: string }): void => {
    if (payload.requestId !== requestId || !event.ports[0]) return
    ipcRenderer.removeListener(IpcChannels.CONTAINERS_LOGS_PORT, onPort)
    resolvePort(event.ports[0])
  }
  ipcRenderer.on(IpcChannels.CONTAINERS_LOGS_PORT, onPort)
  return (
    ipcRenderer.invoke(
      IpcChannels.CONTAINERS_LOGS_OPEN,
      containerId,
      requestId
    ) as Promise<ContainerLogsOpenResult>
  ).then(async (result) => {
    if (!result.ok) {
      ipcRenderer.removeListener(IpcChannels.CONTAINERS_LOGS_PORT, onPort)
      return result
    }
    port = await portReady
    port.onmessage = (event: MessageEvent<ContainerLogMessage>) => onMessage(event.data)
    port.start()
    const close = (): void => {
      port?.close()
      port = null
      void ipcRenderer.invoke(IpcChannels.CONTAINERS_LOGS_CLOSE, result.streamId)
    }
    return { ok: true as const, close }
  })
}

const api: NorthApi = {
  getVersion: (): Promise<string> => ipcRenderer.invoke(IpcChannels.APP_GET_VERSION),
  openWest: () => ipcRenderer.invoke(IpcChannels.APP_OPEN_WEST),
  installWest: () => ipcRenderer.invoke(IpcChannels.APP_INSTALL_WEST),
  cancelWest: () => ipcRenderer.invoke(IpcChannels.APP_CANCEL_WEST),
  onWestProgress: (listener) => {
    const handler = (_event: unknown, percent: number): void => listener(percent)
    ipcRenderer.on(IpcChannels.APP_WEST_PROGRESS, handler)
    return () => ipcRenderer.removeListener(IpcChannels.APP_WEST_PROGRESS, handler)
  },
  westLink: {
    get: () => ipcRenderer.invoke(IpcChannels.WEST_LINK_GET),
    remove: () => ipcRenderer.invoke(IpcChannels.WEST_LINK_REMOVE),
    take: () => ipcRenderer.invoke(IpcChannels.WEST_LINK_TAKE),
    onRequested: (listener) => {
      const handler = (): void => listener()
      ipcRenderer.on(IpcChannels.WEST_LINK_REQUESTED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.WEST_LINK_REQUESTED, handler)
    }
  },
  getIdentity: (): Promise<AppIdentity> => ipcRenderer.invoke(IpcChannels.APP_GET_IDENTITY),
  setTheme: (theme) => ipcRenderer.invoke(IpcChannels.APP_SET_THEME, theme),
  getLaunchAtLogin: () => ipcRenderer.invoke(IpcChannels.APP_GET_LAUNCH_AT_LOGIN),
  setLaunchAtLogin: (enabled) => ipcRenderer.invoke(IpcChannels.APP_SET_LAUNCH_AT_LOGIN, enabled),
  getCloseToTray: () => ipcRenderer.invoke(IpcChannels.APP_GET_CLOSE_TO_TRAY),
  setCloseToTray: (enabled) => ipcRenderer.invoke(IpcChannels.APP_SET_CLOSE_TO_TRAY, enabled),
  setLocale: (locale) => ipcRenderer.invoke(IpcChannels.APP_SET_LOCALE, locale),
  getVpnNotifications: () => ipcRenderer.invoke(IpcChannels.APP_GET_VPN_NOTIFICATIONS),
  setVpnNotifications: (enabled) =>
    ipcRenderer.invoke(IpcChannels.APP_SET_VPN_NOTIFICATIONS, enabled),
  getNativeTitleBar: () => ipcRenderer.invoke(IpcChannels.APP_GET_NATIVE_TITLE_BAR),
  setNativeTitleBar: (enabled) => ipcRenderer.invoke(IpcChannels.APP_SET_NATIVE_TITLE_BAR, enabled),
  window: {
    getState: () => ipcRenderer.invoke(IpcChannels.WINDOW_GET_STATE),
    minimize: () => ipcRenderer.invoke(IpcChannels.WINDOW_MINIMIZE),
    toggleMaximize: () => ipcRenderer.invoke(IpcChannels.WINDOW_TOGGLE_MAXIMIZE),
    close: () => ipcRenderer.invoke(IpcChannels.WINDOW_CLOSE),
    onStateChanged: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, state: WindowState): void => {
        listener(state)
      }
      ipcRenderer.on(IpcChannels.WINDOW_STATE_CHANGED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.WINDOW_STATE_CHANGED, handler)
    }
  },
  listExternalEditors: () => ipcRenderer.invoke(IpcChannels.SETTINGS_LIST_EXTERNAL_EDITORS),
  saveExternalEditors: (input) =>
    ipcRenderer.invoke(IpcChannels.SETTINGS_SAVE_EXTERNAL_EDITORS, input),
  pickExecutable: () => ipcRenderer.invoke(IpcChannels.SETTINGS_PICK_EXECUTABLE),

  workspaces: {
    list: () => ipcRenderer.invoke(IpcChannels.WORKSPACES_LIST),
    activate: (id) => ipcRenderer.invoke(IpcChannels.WORKSPACES_ACTIVATE, id),
    probe: (serverUrl) => ipcRenderer.invoke(IpcChannels.WORKSPACES_PROBE, serverUrl),
    addOrganization: (input) => ipcRenderer.invoke(IpcChannels.WORKSPACES_ADD_ORGANIZATION, input),
    cancelSignIn: () => ipcRenderer.invoke(IpcChannels.WORKSPACES_CANCEL_SIGN_IN),
    copyTargets: (workspaceId) =>
      ipcRenderer.invoke(IpcChannels.WORKSPACES_COPY_TARGETS, workspaceId),
    copy: (input) => ipcRenderer.invoke(IpcChannels.WORKSPACES_COPY, input),
    remove: (id) => ipcRenderer.invoke(IpcChannels.WORKSPACES_REMOVE, id),
    access: () => ipcRenderer.invoke(IpcChannels.WORKSPACES_ACCESS),
    onEvent: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, payload: WorkspaceEvent): void => {
        listener(payload)
      }
      ipcRenderer.on(IpcChannels.WORKSPACES_EVENT, handler)
      return () => ipcRenderer.removeListener(IpcChannels.WORKSPACES_EVENT, handler)
    }
  },

  clients: {
    list: () => ipcRenderer.invoke(IpcChannels.CLIENTS_LIST),
    get: (id) => ipcRenderer.invoke(IpcChannels.CLIENTS_GET, id),
    create: (input) => ipcRenderer.invoke(IpcChannels.CLIENTS_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.CLIENTS_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.CLIENTS_DELETE, id)
  },

  environments: {
    list: (clientId) => ipcRenderer.invoke(IpcChannels.ENVIRONMENTS_LIST, clientId),
    get: (id) => ipcRenderer.invoke(IpcChannels.ENVIRONMENTS_GET, id),
    create: (input) => ipcRenderer.invoke(IpcChannels.ENVIRONMENTS_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.ENVIRONMENTS_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.ENVIRONMENTS_DELETE, id)
  },

  groups: {
    list: (environmentId) => ipcRenderer.invoke(IpcChannels.GROUPS_LIST, environmentId),
    get: (id) => ipcRenderer.invoke(IpcChannels.GROUPS_GET, id),
    create: (input) => ipcRenderer.invoke(IpcChannels.GROUPS_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.GROUPS_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.GROUPS_DELETE, id)
  },

  connections: {
    list: (filter) => ipcRenderer.invoke(IpcChannels.CONNECTIONS_LIST, filter),
    get: (id) => ipcRenderer.invoke(IpcChannels.CONNECTIONS_GET, id),
    create: (input) => ipcRenderer.invoke(IpcChannels.CONNECTIONS_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.CONNECTIONS_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.CONNECTIONS_DELETE, id),
    toggleFavorite: (id) => ipcRenderer.invoke(IpcChannels.CONNECTIONS_TOGGLE_FAVORITE, id),
    duplicate: (id) => ipcRenderer.invoke(IpcChannels.CONNECTIONS_DUPLICATE, id),
    listDirectoryFavorites: (connectionId) =>
      ipcRenderer.invoke(IpcChannels.CONNECTIONS_LIST_DIRECTORY_FAVORITES, connectionId),
    addDirectoryFavorite: (connectionId, path) =>
      ipcRenderer.invoke(IpcChannels.CONNECTIONS_ADD_DIRECTORY_FAVORITE, connectionId, path),
    removeDirectoryFavorite: (connectionId, path) =>
      ipcRenderer.invoke(IpcChannels.CONNECTIONS_REMOVE_DIRECTORY_FAVORITE, connectionId, path)
  },

  accesses: {
    list: (filter) => ipcRenderer.invoke(IpcChannels.ACCESSES_LIST, filter),
    get: (id) => ipcRenderer.invoke(IpcChannels.ACCESSES_GET, id),
    create: (input) => ipcRenderer.invoke(IpcChannels.ACCESSES_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.ACCESSES_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.ACCESSES_DELETE, id),
    toggleFavorite: (id) => ipcRenderer.invoke(IpcChannels.ACCESSES_TOGGLE_FAVORITE, id)
  },

  tags: {
    list: () => ipcRenderer.invoke(IpcChannels.TAGS_LIST),
    create: (input) => ipcRenderer.invoke(IpcChannels.TAGS_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.TAGS_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.TAGS_DELETE, id),
    setForConnection: (input) => ipcRenderer.invoke(IpcChannels.TAGS_SET_FOR_CONNECTION, input),
    listForConnection: (connectionId) =>
      ipcRenderer.invoke(IpcChannels.TAGS_LIST_FOR_CONNECTION, connectionId),
    setForAccess: (input) => ipcRenderer.invoke(IpcChannels.TAGS_SET_FOR_ACCESS, input),
    listForAccess: (accessId) => ipcRenderer.invoke(IpcChannels.TAGS_LIST_FOR_ACCESS, accessId)
  },

  history: {
    list: (filter) => ipcRenderer.invoke(IpcChannels.HISTORY_LIST, filter),
    record: (input) => ipcRenderer.invoke(IpcChannels.HISTORY_RECORD, input)
  },

  search: {
    index: () => ipcRenderer.invoke(IpcChannels.SEARCH_INDEX)
  },

  vault: {
    setSecret: (input) => ipcRenderer.invoke(IpcChannels.VAULT_SET_SECRET, input),
    deleteSecret: (credentialRef) =>
      ipcRenderer.invoke(IpcChannels.VAULT_DELETE_SECRET, credentialRef),
    hasSecret: (credentialRef) => ipcRenderer.invoke(IpcChannels.VAULT_HAS_SECRET, credentialRef),
    isAvailable: () => ipcRenderer.invoke(IpcChannels.VAULT_IS_AVAILABLE),
    revealSecret: (input) => ipcRenderer.invoke(IpcChannels.VAULT_REVEAL_SECRET, input),
    revealConnectionSecret: (connectionId) =>
      ipcRenderer.invoke(IpcChannels.VAULT_REVEAL_CONNECTION_SECRET, connectionId)
  },

  sessions: {
    open: openSession,
    openAccess: (accessId) => ipcRenderer.invoke(IpcChannels.SESSIONS_OPEN_ACCESS, accessId),
    openLocal: openLocalSession,
    openAgentWorkspace: openAgentWorkspaceSession,
    close: (sessionId) => ipcRenderer.invoke(IpcChannels.SESSIONS_CLOSE, sessionId),
    list: () => ipcRenderer.invoke(IpcChannels.SESSIONS_LIST),
    respondHostKey: (response: HostKeyResponse) =>
      ipcRenderer.invoke(IpcChannels.SESSIONS_RESPOND_HOST_KEY, response),
    getClaudeUsage: (sessionId) => ipcRenderer.invoke(IpcChannels.SESSIONS_CLAUDE_USAGE, sessionId),
    classifyPath: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_CLASSIFY_PATH, input),
    listDirectory: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_LIST_DIRECTORY, input),
    changeDirectory: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_CHANGE_DIRECTORY, input),
    cancelDirectoryChange: (input) =>
      ipcRenderer.invoke(IpcChannels.SESSIONS_CANCEL_DIRECTORY_CHANGE, input),
    home: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_HOME, input),
    mkdir: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_MKDIR, input),
    rename: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_RENAME, input),
    delete: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_DELETE, input),
    download: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_DOWNLOAD, input),
    upload: (input) => ipcRenderer.invoke(IpcChannels.SESSIONS_UPLOAD, input),
    write: (sessionId, data) => {
      ipcRenderer.send(IpcChannels.SESSIONS_STDIN, sessionId, data)
    },
    resize: (sessionId, cols, rows) => {
      ipcRenderer.send(IpcChannels.SESSIONS_RESIZE, sessionId, cols, rows)
    },
    ready: (sessionId) => {
      ipcRenderer.send(IpcChannels.SESSIONS_STDOUT_READY, sessionId)
    },
    onStdout: (listener) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        payload: { sessionId: string; message: SessionPortMessage }
      ): void => {
        listener(payload)
      }
      ipcRenderer.on(IpcChannels.SESSIONS_STDOUT, handler)
      return () => ipcRenderer.removeListener(IpcChannels.SESSIONS_STDOUT, handler)
    },
    onStateChanged: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, session: SessionDescriptor): void => {
        listener(session)
      }
      ipcRenderer.on(IpcChannels.SESSIONS_STATE_CHANGED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.SESSIONS_STATE_CHANGED, handler)
    },
    onHostKeyPrompt: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, prompt: HostKeyPrompt): void => {
        listener(prompt)
      }
      ipcRenderer.on(IpcChannels.SESSIONS_HOST_KEY_PROMPT, handler)
      return () => ipcRenderer.removeListener(IpcChannels.SESSIONS_HOST_KEY_PROMPT, handler)
    }
  },

  logFollows: {
    list: () => ipcRenderer.invoke(IpcChannels.LOG_FOLLOWS_LIST),
    start: (input: LogFollowStartInput) => ipcRenderer.invoke(IpcChannels.LOG_FOLLOWS_START, input),
    replay: (followId: string) => ipcRenderer.invoke(IpcChannels.LOG_FOLLOWS_REPLAY, followId),
    stop: (followId: string) => ipcRenderer.invoke(IpcChannels.LOG_FOLLOWS_STOP, followId),
    retry: (followId: string) => ipcRenderer.invoke(IpcChannels.LOG_FOLLOWS_RETRY, followId),
    popOut: (followId: string) => ipcRenderer.invoke(IpcChannels.LOG_FOLLOWS_POP_OUT, followId),
    dock: (followId: string) => ipcRenderer.invoke(IpcChannels.LOG_FOLLOWS_DOCK, followId),
    onChanged: (listener: (follows: LogFollowSnapshot[]) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, follows: LogFollowSnapshot[]): void => {
        listener(follows)
      }
      ipcRenderer.on(IpcChannels.LOG_FOLLOWS_CHANGED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.LOG_FOLLOWS_CHANGED, handler)
    },
    onData: (listener: (chunk: LogFollowChunk) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, chunk: LogFollowChunk): void => {
        listener(chunk)
      }
      ipcRenderer.on(IpcChannels.LOG_FOLLOWS_DATA, handler)
      return () => ipcRenderer.removeListener(IpcChannels.LOG_FOLLOWS_DATA, handler)
    },
    onReset: (listener: (followId: string) => void) => {
      const handler = (_event: Electron.IpcRendererEvent, followId: string): void => {
        listener(followId)
      }
      ipcRenderer.on(IpcChannels.LOG_FOLLOWS_RESET, handler)
      return () => ipcRenderer.removeListener(IpcChannels.LOG_FOLLOWS_RESET, handler)
    }
  },

  fs: {
    list: (input: FsListInput) => ipcRenderer.invoke(IpcChannels.FS_LIST, input),
    mkdir: (input: FsPathInput) => ipcRenderer.invoke(IpcChannels.FS_MKDIR, input),
    rename: (input: FsRenameInput) => ipcRenderer.invoke(IpcChannels.FS_RENAME, input),
    delete: (input: FsPathInput) => ipcRenderer.invoke(IpcChannels.FS_DELETE, input),
    download: (input: FsDownloadInput) => ipcRenderer.invoke(IpcChannels.FS_DOWNLOAD, input),
    upload: (input: FsUploadInput) => ipcRenderer.invoke(IpcChannels.FS_UPLOAD, input),
    cancel: (input: FsCancelInput) => ipcRenderer.invoke(IpcChannels.FS_CANCEL, input),
    home: (sessionId: string) => ipcRenderer.invoke(IpcChannels.FS_HOME, sessionId),
    editOpen: (input) => ipcRenderer.invoke(IpcChannels.FS_EDIT_OPEN, input),
    editSave: (input) => ipcRenderer.invoke(IpcChannels.FS_EDIT_SAVE, input),
    editClose: (input) => ipcRenderer.invoke(IpcChannels.FS_EDIT_CLOSE, input),
    onEditUploaded: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, notice: FsEditNotice): void => {
        listener(notice)
      }
      ipcRenderer.on(IpcChannels.FS_EDIT_UPLOADED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.FS_EDIT_UPLOADED, handler)
    },
    onEditFailed: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, notice: FsEditNotice): void => {
        listener(notice)
      }
      ipcRenderer.on(IpcChannels.FS_EDIT_FAILED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.FS_EDIT_FAILED, handler)
    },
    onProgress: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, progress: TransferProgress): void => {
        listener(progress)
      }
      ipcRenderer.on(IpcChannels.FS_PROGRESS, handler)
      return () => ipcRenderer.removeListener(IpcChannels.FS_PROGRESS, handler)
    },
    getPathForFile: (file: File) => webUtils.getPathForFile(file)
  },

  localFs: {
    info: () => ipcRenderer.invoke(IpcChannels.LOCAL_FS_INFO),
    list: (input: LocalFsPathInput) => ipcRenderer.invoke(IpcChannels.LOCAL_FS_LIST, input),
    mkdir: (input: LocalFsPathInput) => ipcRenderer.invoke(IpcChannels.LOCAL_FS_MKDIR, input),
    rename: (input: LocalFsRenameInput) => ipcRenderer.invoke(IpcChannels.LOCAL_FS_RENAME, input),
    delete: (input: LocalFsPathInput) => ipcRenderer.invoke(IpcChannels.LOCAL_FS_DELETE, input),
    open: (input: LocalFsPathInput) => ipcRenderer.invoke(IpcChannels.LOCAL_FS_OPEN, input)
  },

  serial: {
    listPorts: () => ipcRenderer.invoke(IpcChannels.SERIAL_LIST_PORTS)
  },

  db: {
    test: (input) => ipcRenderer.invoke(IpcChannels.DB_TEST, input),
    introspect: (input) => ipcRenderer.invoke(IpcChannels.DB_INTROSPECT, input),
    query: (input) => ipcRenderer.invoke(IpcChannels.DB_QUERY, input),
    cancel: (input) => ipcRenderer.invoke(IpcChannels.DB_CANCEL, input),
    txState: (input) => ipcRenderer.invoke(IpcChannels.DB_TX_STATE, input),
    setAutoCommit: (input) => ipcRenderer.invoke(IpcChannels.DB_SET_AUTO_COMMIT, input),
    commit: (input) => ipcRenderer.invoke(IpcChannels.DB_COMMIT, input),
    rollback: (input) => ipcRenderer.invoke(IpcChannels.DB_ROLLBACK, input),
    // Session-level transaction controls (auto-commit / commit / rollback).
    pickFile: () => ipcRenderer.invoke(IpcChannels.DB_PICK_FILE),
    export: (input) => ipcRenderer.invoke(IpcChannels.DB_EXPORT, input)
  },

  stats: {
    overview: () => ipcRenderer.invoke(IpcChannels.STATS_OVERVIEW)
  },

  inventory: {
    export: () => ipcRenderer.invoke(IpcChannels.INVENTORY_EXPORT),
    import: () => ipcRenderer.invoke(IpcChannels.INVENTORY_IMPORT),
    importCsv: (options: { allowSecrets: boolean }) =>
      ipcRenderer.invoke(IpcChannels.INVENTORY_IMPORT_CSV, options),
    downloadCsvTemplate: () => ipcRenderer.invoke(IpcChannels.INVENTORY_DOWNLOAD_CSV_TEMPLATE)
  },

  updates: {
    check: () => ipcRenderer.invoke(IpcChannels.UPDATES_CHECK),
    getStatus: () => ipcRenderer.invoke(IpcChannels.UPDATES_GET_STATUS),
    install: () => ipcRenderer.invoke(IpcChannels.UPDATES_INSTALL),
    setChannel: (channel) => ipcRenderer.invoke(IpcChannels.UPDATES_SET_CHANNEL, channel),
    onAvailable: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, info: { version: string }): void => {
        listener(info)
      }
      ipcRenderer.on(IpcChannels.UPDATES_AVAILABLE, handler)
      return () => ipcRenderer.removeListener(IpcChannels.UPDATES_AVAILABLE, handler)
    },
    onStatusChanged: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, status: UpdateStatus): void => {
        listener(status)
      }
      ipcRenderer.on(IpcChannels.UPDATES_STATUS_CHANGED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.UPDATES_STATUS_CHANGED, handler)
    }
  },

  workflows: {
    list: (groupId) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_LIST, groupId),
    get: (id) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_GET, id),
    create: (input) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_CREATE, input),
    copy: (input) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_COPY, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_DELETE, id),
    listVariables: (groupId) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_LIST_VARIABLES, groupId),
    createVariable: (input) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_CREATE_VARIABLE, input),
    updateVariable: (id, input) =>
      ipcRenderer.invoke(IpcChannels.WORKFLOWS_UPDATE_VARIABLE, id, input),
    deleteVariable: (id) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_DELETE_VARIABLE, id),
    listRuns: (groupId, limit) =>
      ipcRenderer.invoke(IpcChannels.WORKFLOWS_LIST_RUNS, groupId, limit),
    getRun: (id) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_GET_RUN, id),
    run: (input) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_RUN, input),
    respond: (input) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_RESPOND, input),
    cancel: (runId) => ipcRenderer.invoke(IpcChannels.WORKFLOWS_CANCEL, runId),
    listConnectionSecrets: (connectionId) =>
      ipcRenderer.invoke(IpcChannels.WORKFLOWS_LIST_CONNECTION_SECRETS, connectionId),
    setConnectionSecret: (input) =>
      ipcRenderer.invoke(IpcChannels.WORKFLOWS_SET_CONNECTION_SECRET, input),
    deleteConnectionSecret: (connectionId, kind) =>
      ipcRenderer.invoke(IpcChannels.WORKFLOWS_DELETE_CONNECTION_SECRET, connectionId, kind),
    listGitTags: (connectionId, repositoryPath, workflowId) =>
      ipcRenderer.invoke(
        IpcChannels.WORKFLOWS_LIST_GIT_TAGS,
        connectionId,
        repositoryPath,
        workflowId
      ),
    onRunEvent: (listener) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        payload: { runId: string; event: import('@shared/types').WorkflowRunEvent }
      ): void => {
        listener(payload)
      }
      ipcRenderer.on(IpcChannels.WORKFLOWS_RUN_EVENT, handler)
      return () => ipcRenderer.removeListener(IpcChannels.WORKFLOWS_RUN_EVENT, handler)
    }
  },

  api: {
    send: (input) => ipcRenderer.invoke(IpcChannels.API_SEND, input),
    cancel: (input) => ipcRenderer.invoke(IpcChannels.API_CANCEL, input),
    pickFiles: (options) => ipcRenderer.invoke(IpcChannels.API_PICK_FILES, options),
    historyList: (input) => ipcRenderer.invoke(IpcChannels.API_HISTORY_LIST, input),
    collectionList: (filter) => ipcRenderer.invoke(IpcChannels.API_COLLECTION_LIST, filter),
    collectionCreate: (input) => ipcRenderer.invoke(IpcChannels.API_COLLECTION_CREATE, input),
    collectionUpdate: (id, input) =>
      ipcRenderer.invoke(IpcChannels.API_COLLECTION_UPDATE, id, input),
    collectionDelete: (id) => ipcRenderer.invoke(IpcChannels.API_COLLECTION_DELETE, id),
    collectionDuplicate: (id) => ipcRenderer.invoke(IpcChannels.API_COLLECTION_DUPLICATE, id),
    collectionImport: (input) => ipcRenderer.invoke(IpcChannels.API_COLLECTION_IMPORT, input),
    collectionExport: (id) => ipcRenderer.invoke(IpcChannels.API_COLLECTION_EXPORT, id),
    folderList: (collectionId) => ipcRenderer.invoke(IpcChannels.API_FOLDER_LIST, collectionId),
    folderCreate: (input) => ipcRenderer.invoke(IpcChannels.API_FOLDER_CREATE, input),
    folderUpdate: (id, input) => ipcRenderer.invoke(IpcChannels.API_FOLDER_UPDATE, id, input),
    folderDelete: (id) => ipcRenderer.invoke(IpcChannels.API_FOLDER_DELETE, id),
    requestList: (collectionId) => ipcRenderer.invoke(IpcChannels.API_REQUEST_LIST, collectionId),
    requestCreate: (input) => ipcRenderer.invoke(IpcChannels.API_REQUEST_CREATE, input),
    requestUpdate: (id, input) => ipcRenderer.invoke(IpcChannels.API_REQUEST_UPDATE, id, input),
    requestDelete: (id) => ipcRenderer.invoke(IpcChannels.API_REQUEST_DELETE, id),
    requestDuplicate: (id) => ipcRenderer.invoke(IpcChannels.API_REQUEST_DUPLICATE, id),
    requestMove: (input) => ipcRenderer.invoke(IpcChannels.API_REQUEST_MOVE, input),
    variableList: (accessId) => ipcRenderer.invoke(IpcChannels.API_VARIABLE_LIST, accessId),
    variableSet: (input) => ipcRenderer.invoke(IpcChannels.API_VARIABLE_SET, input),
    variableDelete: (id) => ipcRenderer.invoke(IpcChannels.API_VARIABLE_DELETE, id),
    presetList: () => ipcRenderer.invoke(IpcChannels.API_PRESET_LIST),
    presetCreate: (input) => ipcRenderer.invoke(IpcChannels.API_PRESET_CREATE, input),
    presetUpdate: (id, input) => ipcRenderer.invoke(IpcChannels.API_PRESET_UPDATE, id, input),
    presetDelete: (id) => ipcRenderer.invoke(IpcChannels.API_PRESET_DELETE, id)
  },
  agentWorkspaces: {
    list: () => ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_LIST),
    create: (input) => ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_DELETE, id),
    pickRepo: () => ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_PICK_REPO),
    checkBranch: (repoPath, branch) =>
      ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_CHECK_BRANCH, repoPath, branch),
    stats: (id) => ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_STATS, id),
    diff: (id) => ipcRenderer.invoke(IpcChannels.AGENT_WORKSPACES_DIFF, id)
  },
  agentBoardColumns: {
    list: () => ipcRenderer.invoke(IpcChannels.AGENT_BOARD_COLUMNS_LIST),
    create: (input) => ipcRenderer.invoke(IpcChannels.AGENT_BOARD_COLUMNS_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.AGENT_BOARD_COLUMNS_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.AGENT_BOARD_COLUMNS_DELETE, id)
  },
  environmentUpdates: {
    list: (environmentId, limit) =>
      ipcRenderer.invoke(IpcChannels.ENVIRONMENT_UPDATES_LIST, environmentId, limit),
    listRecent: (limit) => ipcRenderer.invoke(IpcChannels.ENVIRONMENT_UPDATES_LIST_RECENT, limit),
    saveReleaseNotes: (png, suggestedName) =>
      ipcRenderer.invoke(IpcChannels.ENVIRONMENT_UPDATES_SAVE_RELEASE_NOTES, png, suggestedName)
  },
  terminal: {
    pasteImage: (bytes, mimeType) =>
      ipcRenderer.invoke(IpcChannels.TERMINAL_PASTE_IMAGE, bytes, mimeType)
  },
  tunnels: {
    list: () => ipcRenderer.invoke(IpcChannels.TUNNELS_LIST),
    start: (spec) => ipcRenderer.invoke(IpcChannels.TUNNELS_START, spec),
    stop: (id) => ipcRenderer.invoke(IpcChannels.TUNNELS_STOP, id),
    onChanged: (listener) => {
      const handler = (): void => listener()
      ipcRenderer.on(IpcChannels.TUNNELS_CHANGED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.TUNNELS_CHANGED, handler)
    }
  },
  pipelines: {
    list: () => ipcRenderer.invoke(IpcChannels.PIPELINES_LIST),
    save: (input) => ipcRenderer.invoke(IpcChannels.PIPELINES_SAVE, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.PIPELINES_DELETE, id),
    setSecret: (input) => ipcRenderer.invoke(IpcChannels.PIPELINES_SET_SECRET, input),
    run: (input) => ipcRenderer.invoke(IpcChannels.PIPELINES_RUN, input),
    approve: (input) => ipcRenderer.invoke(IpcChannels.PIPELINES_APPROVE, input),
    cancel: (runId) => ipcRenderer.invoke(IpcChannels.PIPELINES_CANCEL, runId),
    runs: (pipelineId) => ipcRenderer.invoke(IpcChannels.PIPELINES_RUNS, pipelineId),
    lastRuns: () => ipcRenderer.invoke(IpcChannels.PIPELINES_LAST_RUNS),
    runDetail: (runId) => ipcRenderer.invoke(IpcChannels.PIPELINES_RUN_DETAIL, runId),
    connections: () => ipcRenderer.invoke(IpcChannels.PIPELINES_CONNECTIONS),
    onRunEvent: (listener) => {
      const handler = (_e: unknown, payload: PipelineRunEventPayload): void => listener(payload)
      ipcRenderer.on(IpcChannels.PIPELINES_RUN_EVENT, handler)
      return () => ipcRenderer.removeListener(IpcChannels.PIPELINES_RUN_EVENT, handler)
    }
  },
  appVersions: {
    list: (connectionId) => ipcRenderer.invoke(IpcChannels.APP_VERSIONS_LIST, connectionId),
    add: (input) => ipcRenderer.invoke(IpcChannels.APP_VERSIONS_ADD, input),
    remove: (id) => ipcRenderer.invoke(IpcChannels.APP_VERSIONS_REMOVE, id),
    refresh: (connectionId) => ipcRenderer.invoke(IpcChannels.APP_VERSIONS_REFRESH, connectionId)
  },
  connectionMonitors: {
    list: () => ipcRenderer.invoke(IpcChannels.CONNECTION_MONITORS_LIST),
    setEnabled: (connectionId, enabled) =>
      ipcRenderer.invoke(IpcChannels.CONNECTION_MONITORS_SET_ENABLED, connectionId, enabled),
    readMetrics: (connectionId) =>
      ipcRenderer.invoke(IpcChannels.CONNECTION_METRICS_READ, connectionId),
    listEvents: (connectionId, limit) =>
      ipcRenderer.invoke(IpcChannels.CONNECTION_HEALTH_EVENTS_LIST, connectionId, limit),
    listRecentEvents: (limit) =>
      ipcRenderer.invoke(IpcChannels.CONNECTION_HEALTH_EVENTS_LIST_RECENT, limit),
    onHealthChanged: (listener) => {
      const handler = (
        _event: Electron.IpcRendererEvent,
        change: { connectionId: string; status: ConnectionHealthStatus }
      ): void => {
        listener(change)
      }
      ipcRenderer.on(IpcChannels.CONNECTION_HEALTH_CHANGED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.CONNECTION_HEALTH_CHANGED, handler)
    }
  },
  vpn: {
    list: () => ipcRenderer.invoke(IpcChannels.VPN_LIST),
    get: (id) => ipcRenderer.invoke(IpcChannels.VPN_GET, id),
    create: (input) => ipcRenderer.invoke(IpcChannels.VPN_CREATE, input),
    update: (id, input) => ipcRenderer.invoke(IpcChannels.VPN_UPDATE, id, input),
    delete: (id) => ipcRenderer.invoke(IpcChannels.VPN_DELETE, id),
    importOvpn: (input) => ipcRenderer.invoke(IpcChannels.VPN_IMPORT_OVPN, input),
    setSecret: (input) => ipcRenderer.invoke(IpcChannels.VPN_SET_SECRET, input),
    secretStatus: (id) => ipcRenderer.invoke(IpcChannels.VPN_SECRET_STATUS, id),
    connect: (input) => ipcRenderer.invoke(IpcChannels.VPN_CONNECT, input),
    disconnect: (id) => ipcRenderer.invoke(IpcChannels.VPN_DISCONNECT, id),
    status: () => ipcRenderer.invoke(IpcChannels.VPN_STATUS),
    logs: (id) => ipcRenderer.invoke(IpcChannels.VPN_LOGS, id),
    history: (id, limit) => ipcRenderer.invoke(IpcChannels.VPN_HISTORY, id, limit),
    checkConflicts: (id) => ipcRenderer.invoke(IpcChannels.VPN_CHECK_CONFLICTS, id),
    platformSupport: () => ipcRenderer.invoke(IpcChannels.VPN_PLATFORM_SUPPORT),
    getLink: (input) => ipcRenderer.invoke(IpcChannels.VPN_LINK_GET, input),
    setLink: (input) => ipcRenderer.invoke(IpcChannels.VPN_LINK_SET, input),
    helperStatus: () => ipcRenderer.invoke(IpcChannels.VPN_HELPER_STATUS),
    installHelper: () => ipcRenderer.invoke(IpcChannels.VPN_HELPER_INSTALL),
    uninstallHelper: () => ipcRenderer.invoke(IpcChannels.VPN_HELPER_UNINSTALL),
    prepareAccess: (accessId) => ipcRenderer.invoke(IpcChannels.VPN_PREPARE_ACCESS, accessId),
    onStateChanged: (listener) => {
      const handler = (_event: Electron.IpcRendererEvent, state: VpnState): void => {
        listener(state)
      }
      ipcRenderer.on(IpcChannels.VPN_STATE_CHANGED, handler)
      return () => ipcRenderer.removeListener(IpcChannels.VPN_STATE_CHANGED, handler)
    }
  },
  containers: {
    status: () => ipcRenderer.invoke(IpcChannels.CONTAINERS_STATUS),
    list: () => ipcRenderer.invoke(IpcChannels.CONTAINERS_LIST),
    stats: () => ipcRenderer.invoke(IpcChannels.CONTAINERS_STATS),
    act: (input) => ipcRenderer.invoke(IpcChannels.CONTAINERS_ACT, input),
    setMemoryLimit: (input) => ipcRenderer.invoke(IpcChannels.CONTAINERS_SET_MEMORY_LIMIT, input),
    removeStale: () => ipcRenderer.invoke(IpcChannels.CONTAINERS_REMOVE_STALE),
    openLogs: openContainerLogs
  }
}

if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('north', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-expect-error fallback when contextIsolation is disabled
  window.north = api
}
