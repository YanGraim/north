import type { ListDirectoryArgs, ListDirectoryResult } from '../lib/list-directory'
import type {
  ExternalEditor,
  FsEditCloseInput,
  FsEditNotice,
  FsEditOpenInput,
  FsEditOpenResult,
  FsEditSaveInput,
  FsEditSaveResult,
  SaveExternalEditorsInput,
  SaveExternalEditorsResult
} from '../lib/remote-edit'
import type { ClassifyPathArgs, ClassifyPathResult } from '../lib/selection-path'
import type {
  ChangeDirectoryResult,
  SessionDownloadInput,
  SessionHomeResult,
  SessionIdInput,
  SessionMutateResult,
  SessionPathInput,
  SessionRenameInput,
  SessionTransferResult,
  SessionUploadInput
} from '../lib/session-shell'
import type { ThemePreference } from '../lib/theme'
import type {
  ApiCancelInput,
  ApiHistoryListInput,
  ApiSendInput,
  ApiSendResult,
  ClaudeUsage,
  DatabaseIntrospection,
  DatabaseQueryResult,
  DatabaseTestInput,
  DatabaseTestResult,
  DatabaseTxState,
  DbCancelInput,
  DbCommitInput,
  DbExportInput,
  DbExportResult,
  DbIntrospectInput,
  DbQueryInput,
  DbRollbackInput,
  DbSetAutoCommitInput,
  DbTxStateInput,
  FsCancelInput,
  FsDownloadInput,
  FsListInput,
  FsPathInput,
  FsRenameInput,
  FsUploadInput,
  HostKeyPrompt,
  HostKeyResponse,
  LocalFsInfo,
  LocalFsPathInput,
  LocalFsRenameInput,
  RemoteEntry,
  SessionDescriptor,
  SessionPortMessage,
  TransferHandle,
  TransferProgress
} from '../protocols'
import type {
  Access,
  AgentBoardColumn,
  AgentWorkspace,
  AgentWorkspaceBranchStatus,
  AgentWorkspaceDiff,
  AgentWorkspaceStats,
  ApiCollection,
  ApiCollectionExportResult,
  ApiCollectionImportInput,
  ApiCollectionImportResult,
  ApiCollectionListFilter,
  ApiFolder,
  ApiPreset,
  ApiRequest,
  ApiRequestHistoryEntry,
  ApiVariablePublic,
  ApprovePipelineRunInput,
  AppVersion,
  Client,
  Connection,
  ConnectionHealthEvent,
  ConnectionHealthStatus,
  ConnectionHistoryEntry,
  ConnectionMonitor,
  ConnectionSecret,
  CopyWorkflowInput,
  CreateAccessInput,
  CreateAgentBoardColumnInput,
  CreateAgentWorkspaceInput,
  CreateApiCollectionInput,
  CreateApiFolderInput,
  CreateApiPresetInput,
  CreateApiRequestInput,
  CreateAppVersionInput,
  CreateClientInput,
  CreateConnectionInput,
  CreateEnvironmentInput,
  CreateGroupInput,
  CreateGroupVariableInput,
  CreateTagInput,
  CreateWorkflowInput,
  DirectoryFavoriteAddResult,
  Environment,
  EnvironmentUpdate,
  Group,
  GroupVariable,
  ImportReport,
  ListAccessesFilter,
  ListConnectionsFilter,
  ListHistoryFilter,
  LogFollowChunk,
  LogFollowReplay,
  LogFollowSnapshot,
  LogFollowStartInput,
  LogFollowStartResult,
  MoveApiRequestInput,
  Pipeline,
  PipelineRun,
  PipelineRunDetail,
  PipelineRunEventPayload,
  RecordConnectionInput,
  RevealSecretInput,
  RunPipelineInput,
  SavePipelineInput,
  SearchIndexItem,
  SerialPortInfo,
  ServerMetrics,
  SetAccessTagsInput,
  SetApiVariableInput,
  SetConnectionSecretInput,
  SetConnectionTagsInput,
  SetPipelineSecretInput,
  SetSecretInput,
  StartWorkflowRunInput,
  StatsOverview,
  Tag,
  TunnelSpec,
  TunnelState,
  UpdateAccessInput,
  UpdateAgentBoardColumnInput,
  UpdateAgentWorkspaceInput,
  UpdateApiCollectionInput,
  UpdateApiFolderInput,
  UpdateApiPresetInput,
  UpdateApiRequestInput,
  UpdateChannel,
  UpdateClientInput,
  UpdateConnectionInput,
  UpdateEnvironmentInput,
  UpdateGroupInput,
  UpdateGroupVariableInput,
  UpdateStatus,
  UpdateTagInput,
  UpdateWorkflowInput,
  Workflow,
  WorkflowRun,
  WorkflowRunEvent,
  WorkflowRunRespondInput
} from '../types'
import type { AppIdentity } from '../types/app-identity'
import type {
  ContainerActionInput,
  ContainerEngineStatus,
  ContainerErrorCode,
  ContainerListing,
  ContainerLogMessage,
  ContainerLogsOpenResult,
  ContainerMemoryLimitInput,
  ContainerResult,
  ContainerStats
} from '../types/containers'
import type {
  CreateVpnProfileInput,
  ImportOvpnInput,
  OvpnImportResult,
  SetVpnLinkInput,
  SetVpnSecretInput,
  UpdateVpnProfileInput,
  VpnConflict,
  VpnConnectInput,
  VpnHelperStatus,
  VpnHistoryEntry,
  VpnLinkTarget,
  VpnPlatformSupport,
  VpnProfile,
  VpnSecretStatus,
  VpnState
} from '../types/vpn'
import type {
  AddOrganizationInput,
  CopyTargetTree,
  CopyToWorkspaceInput,
  CopyToWorkspaceReport,
  OrganizationServerInfo,
  Workspace,
  WorkspaceEvent
} from '../types/workspace'
import type { WorkspaceAccess } from '../types/workspace-access'
import { IpcChannels } from './channels'

/**
 * Contrato tipado de invoke (request/response) entre renderer e main.
 * Adicione novos canais aqui; main, preload e hooks devem seguir este mapa.
 */
export interface IpcInvokeMap {
  [IpcChannels.APP_OPEN_WEST]: {
    args: []
    result: WestOffer | null
  }
  [IpcChannels.APP_INSTALL_WEST]: {
    args: []
    result: WestInstallResult
  }
  [IpcChannels.APP_CANCEL_WEST]: {
    args: []
    result: void
  }
  [IpcChannels.WEST_LINK_GET]: {
    args: []
    result: WestLinkState
  }
  [IpcChannels.WEST_LINK_REMOVE]: {
    args: []
    result: WestLinkState
  }
  [IpcChannels.WEST_LINK_TAKE]: {
    args: []
    result: WestRequest | null
  }
  [IpcChannels.APP_GET_VERSION]: {
    args: []
    result: string
  }
  [IpcChannels.APP_GET_IDENTITY]: {
    args: []
    result: AppIdentity
  }
  [IpcChannels.APP_SET_THEME]: {
    args: [theme: ThemePreference]
    result: undefined
  }
  [IpcChannels.APP_GET_LAUNCH_AT_LOGIN]: { args: []; result: boolean }
  /** returns what the OS actually has afterwards */
  [IpcChannels.APP_SET_LAUNCH_AT_LOGIN]: { args: [enabled: boolean]; result: boolean }
  /** `enabled` is what the switch shows; a saved VPN forces it on (`locked`). */
  [IpcChannels.APP_GET_CLOSE_TO_TRAY]: { args: []; result: CloseToTrayState }
  [IpcChannels.APP_SET_CLOSE_TO_TRAY]: { args: [enabled: boolean]; result: CloseToTrayState }
  [IpcChannels.APP_SET_LOCALE]: { args: [locale: AppLocale]; result: undefined }
  /** Absent on disk means on. Applies to connect, disconnect, and drop notices. */
  [IpcChannels.APP_GET_VPN_NOTIFICATIONS]: { args: []; result: boolean }
  [IpcChannels.APP_SET_VPN_NOTIFICATIONS]: { args: [enabled: boolean]; result: boolean }
  [IpcChannels.APP_GET_NATIVE_TITLE_BAR]: { args: []; result: boolean }
  [IpcChannels.APP_SET_NATIVE_TITLE_BAR]: { args: [enabled: boolean]; result: boolean }
  [IpcChannels.WINDOW_GET_STATE]: { args: []; result: WindowState }
  [IpcChannels.WINDOW_MINIMIZE]: { args: []; result: void }
  [IpcChannels.WINDOW_TOGGLE_MAXIMIZE]: { args: []; result: void }
  [IpcChannels.WINDOW_CLOSE]: { args: []; result: void }
  [IpcChannels.SETTINGS_LIST_EXTERNAL_EDITORS]: {
    args: []
    result: { editors: ExternalEditor[] }
  }
  [IpcChannels.SETTINGS_SAVE_EXTERNAL_EDITORS]: {
    args: [input: SaveExternalEditorsInput]
    result: SaveExternalEditorsResult
  }
  [IpcChannels.SETTINGS_PICK_EXECUTABLE]: { args: []; result: string | null }

  [IpcChannels.WORKSPACES_LIST]: { args: []; result: Workspace[] }
  [IpcChannels.WORKSPACES_ACTIVATE]: { args: [id: string]; result: Workspace }
  [IpcChannels.WORKSPACES_CANCEL_SIGN_IN]: { args: []; result: void }
  [IpcChannels.WORKSPACES_COPY_TARGETS]: { args: [workspaceId: string]; result: CopyTargetTree }
  [IpcChannels.WORKSPACES_COPY]: {
    args: [input: CopyToWorkspaceInput]
    result: CopyToWorkspaceReport
  }
  [IpcChannels.WORKSPACES_PROBE]: { args: [serverUrl: string]; result: OrganizationServerInfo }
  [IpcChannels.WORKSPACES_ADD_ORGANIZATION]: {
    args: [input: AddOrganizationInput]
    result: Workspace
  }
  [IpcChannels.WORKSPACES_REMOVE]: { args: [id: string]; result: undefined }
  [IpcChannels.WORKSPACES_ACCESS]: { args: []; result: WorkspaceAccess }

  [IpcChannels.CLIENTS_LIST]: { args: []; result: Client[] }
  [IpcChannels.CLIENTS_GET]: { args: [id: string]; result: Client | null }
  [IpcChannels.CLIENTS_CREATE]: { args: [input: CreateClientInput]; result: Client }
  [IpcChannels.CLIENTS_UPDATE]: {
    args: [id: string, input: UpdateClientInput]
    result: Client
  }
  [IpcChannels.CLIENTS_DELETE]: { args: [id: string]; result: undefined }

  [IpcChannels.ENVIRONMENTS_LIST]: {
    args: [clientId?: string]
    result: Environment[]
  }
  [IpcChannels.ENVIRONMENTS_GET]: { args: [id: string]; result: Environment | null }
  [IpcChannels.ENVIRONMENTS_CREATE]: {
    args: [input: CreateEnvironmentInput]
    result: Environment
  }
  [IpcChannels.ENVIRONMENTS_UPDATE]: {
    args: [id: string, input: UpdateEnvironmentInput]
    result: Environment
  }
  [IpcChannels.ENVIRONMENTS_DELETE]: { args: [id: string]; result: undefined }

  [IpcChannels.GROUPS_LIST]: { args: [environmentId?: string]; result: Group[] }
  [IpcChannels.GROUPS_GET]: { args: [id: string]; result: Group | null }
  [IpcChannels.GROUPS_CREATE]: { args: [input: CreateGroupInput]; result: Group }
  [IpcChannels.GROUPS_UPDATE]: {
    args: [id: string, input: UpdateGroupInput]
    result: Group
  }
  [IpcChannels.GROUPS_DELETE]: { args: [id: string]; result: undefined }

  [IpcChannels.CONNECTIONS_LIST]: {
    args: [filter?: ListConnectionsFilter]
    result: Connection[]
  }
  [IpcChannels.CONNECTIONS_GET]: { args: [id: string]; result: Connection | null }
  [IpcChannels.CONNECTIONS_CREATE]: {
    args: [input: CreateConnectionInput]
    result: Connection
  }
  [IpcChannels.CONNECTIONS_UPDATE]: {
    args: [id: string, input: UpdateConnectionInput]
    result: Connection
  }
  [IpcChannels.CONNECTIONS_DELETE]: { args: [id: string]; result: undefined }
  [IpcChannels.CONNECTIONS_TOGGLE_FAVORITE]: {
    args: [id: string]
    result: Connection
  }
  [IpcChannels.CONNECTIONS_DUPLICATE]: { args: [id: string]; result: Connection }
  [IpcChannels.CONNECTIONS_LIST_DIRECTORY_FAVORITES]: {
    args: [connectionId: string]
    result: string[]
  }
  [IpcChannels.CONNECTIONS_ADD_DIRECTORY_FAVORITE]: {
    args: [connectionId: string, path: string]
    result: DirectoryFavoriteAddResult
  }
  [IpcChannels.CONNECTIONS_REMOVE_DIRECTORY_FAVORITE]: {
    args: [connectionId: string, path: string]
    result: undefined
  }

  [IpcChannels.ACCESSES_LIST]: {
    args: [filter?: ListAccessesFilter]
    result: Access[]
  }
  [IpcChannels.ACCESSES_GET]: { args: [id: string]; result: Access | null }
  [IpcChannels.ACCESSES_CREATE]: {
    args: [input: CreateAccessInput]
    result: Access
  }
  [IpcChannels.ACCESSES_UPDATE]: {
    args: [id: string, input: UpdateAccessInput]
    result: Access
  }
  [IpcChannels.ACCESSES_DELETE]: { args: [id: string]; result: undefined }
  [IpcChannels.ACCESSES_TOGGLE_FAVORITE]: {
    args: [id: string]
    result: Access
  }

  [IpcChannels.TAGS_LIST]: { args: []; result: Tag[] }
  [IpcChannels.TAGS_CREATE]: { args: [input: CreateTagInput]; result: Tag }
  [IpcChannels.TAGS_UPDATE]: { args: [id: string, input: UpdateTagInput]; result: Tag }
  [IpcChannels.TAGS_DELETE]: { args: [id: string]; result: undefined }
  [IpcChannels.TAGS_SET_FOR_CONNECTION]: {
    args: [input: SetConnectionTagsInput]
    result: Tag[]
  }
  [IpcChannels.TAGS_LIST_FOR_CONNECTION]: {
    args: [connectionId: string]
    result: Tag[]
  }
  [IpcChannels.TAGS_SET_FOR_ACCESS]: {
    args: [input: SetAccessTagsInput]
    result: Tag[]
  }
  [IpcChannels.TAGS_LIST_FOR_ACCESS]: {
    args: [accessId: string]
    result: Tag[]
  }

  [IpcChannels.HISTORY_LIST]: {
    args: [filter?: ListHistoryFilter]
    result: ConnectionHistoryEntry[]
  }
  [IpcChannels.HISTORY_RECORD]: {
    args: [input: RecordConnectionInput]
    result: ConnectionHistoryEntry
  }

  [IpcChannels.SEARCH_INDEX]: {
    args: []
    result: SearchIndexItem[]
  }

  [IpcChannels.VAULT_SET_SECRET]: {
    args: [input: SetSecretInput]
    result: string
  }
  [IpcChannels.VAULT_DELETE_SECRET]: {
    args: [credentialRef: string]
    result: undefined
  }
  [IpcChannels.VAULT_HAS_SECRET]: {
    args: [credentialRef: string]
    result: boolean
  }
  [IpcChannels.VAULT_IS_AVAILABLE]: {
    args: []
    result: boolean
  }
  [IpcChannels.VAULT_REVEAL_SECRET]: {
    args: [input: RevealSecretInput]
    result: string
  }
  [IpcChannels.VAULT_REVEAL_CONNECTION_SECRET]: {
    args: [connectionId: string]
    result: string | null
  }

  [IpcChannels.SESSIONS_OPEN]: {
    /** `as: 'sftp'` opens an SSH connection's file browser instead of its terminal. */
    args: [connectionId: string, requestId: string, as?: 'sftp']
    result: SessionDescriptor
  }
  [IpcChannels.SESSIONS_OPEN_ACCESS]: {
    args: [accessId: string]
    result: SessionDescriptor
  }
  [IpcChannels.SESSIONS_OPEN_LOCAL]: {
    args: [requestId: string]
    result: SessionDescriptor
  }
  [IpcChannels.SESSIONS_OPEN_AGENT_WORKSPACE]: {
    args: [workspaceId: string, requestId: string]
    result: SessionDescriptor
  }
  [IpcChannels.SESSIONS_CLOSE]: {
    args: [sessionId: string]
    result: undefined
  }
  [IpcChannels.SESSIONS_LIST]: {
    args: []
    result: SessionDescriptor[]
  }
  [IpcChannels.SESSIONS_RESPOND_HOST_KEY]: {
    args: [response: HostKeyResponse]
    result: undefined
  }
  [IpcChannels.SESSIONS_CLAUDE_USAGE]: {
    args: [sessionId: string]
    result: ClaudeUsage | null
  }
  [IpcChannels.SESSIONS_CLASSIFY_PATH]: {
    args: [input: ClassifyPathArgs]
    result: ClassifyPathResult
  }
  [IpcChannels.SESSIONS_LIST_DIRECTORY]: {
    args: [input: ListDirectoryArgs]
    result: ListDirectoryResult
  }
  [IpcChannels.SESSIONS_CHANGE_DIRECTORY]: {
    args: [input: SessionPathInput]
    result: ChangeDirectoryResult
  }
  [IpcChannels.SESSIONS_CANCEL_DIRECTORY_CHANGE]: {
    args: [input: SessionIdInput]
    result: undefined
  }
  [IpcChannels.SESSIONS_HOME]: {
    args: [input: SessionIdInput]
    result: SessionHomeResult
  }
  [IpcChannels.SESSIONS_MKDIR]: {
    args: [input: SessionPathInput]
    result: SessionMutateResult
  }
  [IpcChannels.SESSIONS_RENAME]: {
    args: [input: SessionRenameInput]
    result: SessionMutateResult
  }
  [IpcChannels.SESSIONS_DELETE]: {
    args: [input: SessionPathInput]
    result: SessionMutateResult
  }
  [IpcChannels.SESSIONS_DOWNLOAD]: {
    args: [input: SessionDownloadInput]
    result: SessionTransferResult
  }
  [IpcChannels.SESSIONS_UPLOAD]: {
    args: [input: SessionUploadInput]
    result: SessionTransferResult
  }

  [IpcChannels.LOG_FOLLOWS_LIST]: {
    args: []
    result: LogFollowSnapshot[]
  }
  [IpcChannels.LOG_FOLLOWS_START]: {
    args: [input: LogFollowStartInput]
    result: LogFollowStartResult
  }
  [IpcChannels.LOG_FOLLOWS_REPLAY]: {
    args: [followId: string]
    result: LogFollowReplay | null
  }
  [IpcChannels.LOG_FOLLOWS_STOP]: {
    args: [followId: string]
    result: undefined
  }
  [IpcChannels.LOG_FOLLOWS_RETRY]: {
    args: [followId: string]
    result: LogFollowSnapshot | null
  }
  [IpcChannels.LOG_FOLLOWS_POP_OUT]: {
    args: [followId: string]
    result: LogFollowSnapshot | null
  }
  [IpcChannels.LOG_FOLLOWS_DOCK]: {
    args: [followId: string]
    result: LogFollowSnapshot | null
  }

  [IpcChannels.FS_LIST]: {
    args: [input: FsListInput]
    result: RemoteEntry[]
  }
  [IpcChannels.FS_MKDIR]: {
    args: [input: FsPathInput]
    result: undefined
  }
  [IpcChannels.FS_RENAME]: {
    args: [input: FsRenameInput]
    result: undefined
  }
  [IpcChannels.FS_DELETE]: {
    args: [input: FsPathInput]
    result: undefined
  }
  [IpcChannels.FS_DOWNLOAD]: {
    args: [input: FsDownloadInput]
    result: TransferHandle
  }
  [IpcChannels.FS_UPLOAD]: {
    args: [input: FsUploadInput]
    result: TransferHandle
  }
  [IpcChannels.FS_HOME]: {
    args: [sessionId: string]
    result: string
  }
  [IpcChannels.FS_CANCEL]: {
    args: [input: FsCancelInput]
    result: undefined
  }
  [IpcChannels.FS_EDIT_OPEN]: {
    args: [input: FsEditOpenInput]
    result: FsEditOpenResult
  }
  [IpcChannels.FS_EDIT_SAVE]: {
    args: [input: FsEditSaveInput]
    result: FsEditSaveResult
  }
  [IpcChannels.FS_EDIT_CLOSE]: {
    args: [input: FsEditCloseInput]
    result: undefined
  }

  [IpcChannels.LOCAL_FS_INFO]: {
    args: []
    result: LocalFsInfo
  }
  [IpcChannels.LOCAL_FS_LIST]: {
    args: [input: LocalFsPathInput]
    result: RemoteEntry[]
  }
  [IpcChannels.LOCAL_FS_MKDIR]: {
    args: [input: LocalFsPathInput]
    result: undefined
  }
  [IpcChannels.LOCAL_FS_RENAME]: {
    args: [input: LocalFsRenameInput]
    result: undefined
  }
  [IpcChannels.LOCAL_FS_DELETE]: {
    args: [input: LocalFsPathInput]
    result: undefined
  }
  [IpcChannels.LOCAL_FS_OPEN]: {
    args: [input: LocalFsPathInput]
    result: undefined
  }

  [IpcChannels.SERIAL_LIST_PORTS]: {
    args: []
    result: SerialPortInfo[]
  }

  [IpcChannels.DB_TEST]: {
    args: [input: DatabaseTestInput]
    result: DatabaseTestResult
  }
  [IpcChannels.DB_INTROSPECT]: {
    args: [input: DbIntrospectInput]
    result: DatabaseIntrospection
  }
  [IpcChannels.DB_QUERY]: {
    args: [input: DbQueryInput]
    result: DatabaseQueryResult
  }
  [IpcChannels.DB_CANCEL]: {
    args: [input: DbCancelInput]
    result: undefined
  }
  [IpcChannels.DB_TX_STATE]: {
    args: [input: DbTxStateInput]
    result: DatabaseTxState
  }
  [IpcChannels.DB_SET_AUTO_COMMIT]: {
    args: [input: DbSetAutoCommitInput]
    result: DatabaseTxState
  }
  [IpcChannels.DB_COMMIT]: {
    args: [input: DbCommitInput]
    result: DatabaseTxState
  }
  [IpcChannels.DB_ROLLBACK]: {
    args: [input: DbRollbackInput]
    result: DatabaseTxState
  }
  [IpcChannels.DB_PICK_FILE]: {
    args: []
    result: string | null
  }
  [IpcChannels.DB_EXPORT]: {
    args: [input: DbExportInput]
    result: DbExportResult
  }

  [IpcChannels.STATS_OVERVIEW]: {
    args: []
    result: StatsOverview
  }

  [IpcChannels.INVENTORY_EXPORT]: {
    args: []
    result: { canceled: boolean; filePath: string | null }
  }
  [IpcChannels.INVENTORY_IMPORT]: {
    args: []
    result: { canceled: boolean; report: ImportReport | null }
  }
  [IpcChannels.INVENTORY_IMPORT_CSV]: {
    args: [options: { allowSecrets: boolean }]
    result: { canceled: boolean; report: ImportReport | null }
  }
  [IpcChannels.INVENTORY_DOWNLOAD_CSV_TEMPLATE]: {
    args: []
    result: { canceled: boolean; filePath: string | null }
  }

  [IpcChannels.UPDATES_CHECK]: {
    args: []
    result: UpdateStatus
  }
  [IpcChannels.UPDATES_INSTALL]: {
    args: []
    result: undefined
  }
  [IpcChannels.UPDATES_SET_CHANNEL]: {
    args: [channel: UpdateChannel]
    result: UpdateStatus
  }
  [IpcChannels.UPDATES_GET_STATUS]: {
    args: []
    result: UpdateStatus
  }

  [IpcChannels.WORKFLOWS_LIST]: {
    args: [groupId: string]
    result: Workflow[]
  }
  [IpcChannels.WORKFLOWS_GET]: {
    args: [id: string]
    result: Workflow | null
  }
  [IpcChannels.WORKFLOWS_CREATE]: {
    args: [input: CreateWorkflowInput]
    result: Workflow
  }
  [IpcChannels.WORKFLOWS_COPY]: {
    args: [input: CopyWorkflowInput]
    result: Workflow[]
  }
  [IpcChannels.WORKFLOWS_UPDATE]: {
    args: [id: string, input: UpdateWorkflowInput]
    result: Workflow
  }
  [IpcChannels.WORKFLOWS_DELETE]: {
    args: [id: string]
    result: undefined
  }
  [IpcChannels.WORKFLOWS_LIST_VARIABLES]: {
    args: [groupId: string]
    result: GroupVariable[]
  }
  [IpcChannels.WORKFLOWS_CREATE_VARIABLE]: {
    args: [input: CreateGroupVariableInput]
    result: GroupVariable
  }
  [IpcChannels.WORKFLOWS_UPDATE_VARIABLE]: {
    args: [id: string, input: UpdateGroupVariableInput]
    result: GroupVariable
  }
  [IpcChannels.WORKFLOWS_DELETE_VARIABLE]: {
    args: [id: string]
    result: undefined
  }
  [IpcChannels.WORKFLOWS_LIST_RUNS]: {
    args: [groupId: string, limit?: number]
    result: WorkflowRun[]
  }
  [IpcChannels.WORKFLOWS_GET_RUN]: {
    args: [id: string]
    result: WorkflowRun | null
  }
  [IpcChannels.WORKFLOWS_RUN]: {
    args: [input: StartWorkflowRunInput]
    result: WorkflowRun
  }
  [IpcChannels.WORKFLOWS_RESPOND]: {
    args: [input: WorkflowRunRespondInput]
    result: undefined
  }
  [IpcChannels.WORKFLOWS_CANCEL]: {
    args: [runId: string]
    result: undefined
  }
  [IpcChannels.WORKFLOWS_LIST_CONNECTION_SECRETS]: {
    args: [connectionId: string]
    result: ConnectionSecret[]
  }
  [IpcChannels.WORKFLOWS_SET_CONNECTION_SECRET]: {
    args: [input: SetConnectionSecretInput]
    result: ConnectionSecret
  }
  [IpcChannels.WORKFLOWS_DELETE_CONNECTION_SECRET]: {
    args: [connectionId: string, kind: string]
    result: undefined
  }
  [IpcChannels.WORKFLOWS_LIST_GIT_TAGS]: {
    args: [connectionId: string, repositoryPath: string, workflowId?: string]
    result: string[]
  }

  [IpcChannels.API_SEND]: {
    args: [input: ApiSendInput]
    result: ApiSendResult
  }
  [IpcChannels.API_PICK_FILES]: {
    args: [options: { multiple: boolean }]
    result: string[]
  }
  [IpcChannels.API_CANCEL]: {
    args: [input: ApiCancelInput]
    result: undefined
  }
  [IpcChannels.API_HISTORY_LIST]: {
    args: [input: ApiHistoryListInput]
    result: ApiRequestHistoryEntry[]
  }
  [IpcChannels.API_COLLECTION_LIST]: {
    args: [filter?: ApiCollectionListFilter]
    result: ApiCollection[]
  }
  [IpcChannels.API_COLLECTION_CREATE]: {
    args: [input: CreateApiCollectionInput]
    result: ApiCollection
  }
  [IpcChannels.API_COLLECTION_UPDATE]: {
    args: [id: string, input: UpdateApiCollectionInput]
    result: ApiCollection
  }
  [IpcChannels.API_COLLECTION_DELETE]: {
    args: [id: string]
    result: undefined
  }
  [IpcChannels.API_COLLECTION_DUPLICATE]: {
    args: [id: string]
    result: ApiCollection
  }
  [IpcChannels.API_COLLECTION_IMPORT]: {
    args: [input: ApiCollectionImportInput]
    result: ApiCollectionImportResult
  }
  [IpcChannels.API_COLLECTION_EXPORT]: {
    args: [id: string]
    result: ApiCollectionExportResult
  }
  [IpcChannels.API_FOLDER_LIST]: {
    args: [collectionId: string]
    result: ApiFolder[]
  }
  [IpcChannels.API_FOLDER_CREATE]: {
    args: [input: CreateApiFolderInput]
    result: ApiFolder
  }
  [IpcChannels.API_FOLDER_UPDATE]: {
    args: [id: string, input: UpdateApiFolderInput]
    result: ApiFolder
  }
  [IpcChannels.API_FOLDER_DELETE]: {
    args: [id: string]
    result: undefined
  }
  [IpcChannels.API_REQUEST_LIST]: {
    args: [collectionId: string]
    result: ApiRequest[]
  }
  [IpcChannels.API_REQUEST_CREATE]: {
    args: [input: CreateApiRequestInput]
    result: ApiRequest
  }
  [IpcChannels.API_REQUEST_UPDATE]: {
    args: [id: string, input: UpdateApiRequestInput]
    result: ApiRequest
  }
  [IpcChannels.API_REQUEST_DELETE]: {
    args: [id: string]
    result: undefined
  }
  [IpcChannels.API_REQUEST_DUPLICATE]: {
    args: [id: string]
    result: ApiRequest
  }
  [IpcChannels.API_REQUEST_MOVE]: {
    args: [input: MoveApiRequestInput]
    result: ApiRequest
  }
  [IpcChannels.API_VARIABLE_LIST]: {
    args: [accessId: string]
    result: ApiVariablePublic[]
  }
  [IpcChannels.API_VARIABLE_SET]: {
    args: [input: SetApiVariableInput]
    result: ApiVariablePublic
  }
  [IpcChannels.API_VARIABLE_DELETE]: {
    args: [id: string]
    result: undefined
  }
  [IpcChannels.API_PRESET_LIST]: {
    args: []
    result: ApiPreset[]
  }
  [IpcChannels.API_PRESET_CREATE]: {
    args: [input: CreateApiPresetInput]
    result: ApiPreset
  }
  [IpcChannels.API_PRESET_UPDATE]: {
    args: [id: string, input: UpdateApiPresetInput]
    result: ApiPreset
  }
  [IpcChannels.API_PRESET_DELETE]: {
    args: [id: string]
    result: undefined
  }

  [IpcChannels.AGENT_WORKSPACES_LIST]: {
    args: []
    result: AgentWorkspace[]
  }
  [IpcChannels.AGENT_WORKSPACES_CREATE]: {
    args: [input: CreateAgentWorkspaceInput]
    result: AgentWorkspace
  }
  [IpcChannels.AGENT_WORKSPACES_UPDATE]: {
    args: [id: string, input: UpdateAgentWorkspaceInput]
    result: AgentWorkspace
  }
  [IpcChannels.AGENT_WORKSPACES_DELETE]: {
    args: [id: string]
    result: undefined
  }
  [IpcChannels.AGENT_WORKSPACES_PICK_REPO]: {
    args: []
    result: string | null
  }
  [IpcChannels.AGENT_WORKSPACES_CHECK_BRANCH]: {
    args: [repoPath: string, branch: string]
    result: AgentWorkspaceBranchStatus
  }
  [IpcChannels.AGENT_WORKSPACES_STATS]: {
    args: [id: string]
    result: AgentWorkspaceStats | null
  }
  [IpcChannels.AGENT_WORKSPACES_DIFF]: {
    args: [id: string]
    result: AgentWorkspaceDiff | null
  }

  [IpcChannels.AGENT_BOARD_COLUMNS_LIST]: {
    args: []
    result: AgentBoardColumn[]
  }
  [IpcChannels.AGENT_BOARD_COLUMNS_CREATE]: {
    args: [input: CreateAgentBoardColumnInput]
    result: AgentBoardColumn
  }
  [IpcChannels.AGENT_BOARD_COLUMNS_UPDATE]: {
    args: [id: string, input: UpdateAgentBoardColumnInput]
    result: AgentBoardColumn
  }
  [IpcChannels.AGENT_BOARD_COLUMNS_DELETE]: {
    args: [id: string]
    result: undefined
  }

  [IpcChannels.ENVIRONMENT_UPDATES_LIST]: {
    args: [environmentId: string, limit?: number]
    result: EnvironmentUpdate[]
  }
  [IpcChannels.ENVIRONMENT_UPDATES_LIST_RECENT]: {
    args: [limit?: number]
    result: EnvironmentUpdate[]
  }
  [IpcChannels.ENVIRONMENT_UPDATES_SAVE_RELEASE_NOTES]: {
    args: [png: Uint8Array, suggestedName: string]
    result: { canceled: boolean; filePath: string | null }
  }

  [IpcChannels.TERMINAL_PASTE_IMAGE]: {
    args: [bytes: Uint8Array, mimeType: string]
    result: string
  }

  [IpcChannels.CONNECTION_MONITORS_LIST]: {
    args: []
    result: ConnectionMonitor[]
  }
  [IpcChannels.CONNECTION_MONITORS_SET_ENABLED]: {
    args: [connectionId: string, enabled: boolean]
    result: ConnectionMonitor
  }
  [IpcChannels.TUNNELS_LIST]: { args: []; result: TunnelState[] }
  [IpcChannels.TUNNELS_START]: { args: [spec: TunnelSpec]; result: TunnelState }
  [IpcChannels.TUNNELS_STOP]: { args: [id: string]; result: void }
  [IpcChannels.PIPELINES_LIST]: { args: []; result: Pipeline[] }
  [IpcChannels.PIPELINES_SAVE]: { args: [input: SavePipelineInput]; result: Pipeline }
  [IpcChannels.PIPELINES_DELETE]: { args: [id: string]; result: boolean }
  [IpcChannels.PIPELINES_SET_SECRET]: { args: [input: SetPipelineSecretInput]; result: Pipeline }
  [IpcChannels.PIPELINES_RUN]: { args: [input: RunPipelineInput]; result: PipelineRun }
  [IpcChannels.PIPELINES_APPROVE]: { args: [input: ApprovePipelineRunInput]; result: boolean }
  [IpcChannels.PIPELINES_CANCEL]: { args: [runId: string]; result: boolean }
  [IpcChannels.PIPELINES_RUNS]: { args: [pipelineId: string]; result: PipelineRun[] }
  [IpcChannels.PIPELINES_LAST_RUNS]: { args: []; result: PipelineRun[] }
  [IpcChannels.PIPELINES_RUN_DETAIL]: { args: [runId: string]; result: PipelineRunDetail | null }
  [IpcChannels.PIPELINES_CONNECTIONS]: { args: []; result: Array<{ id: string; name: string }> }
  [IpcChannels.APP_VERSIONS_LIST]: { args: [connectionId?: string]; result: AppVersion[] }
  [IpcChannels.APP_VERSIONS_ADD]: { args: [input: CreateAppVersionInput]; result: AppVersion }
  [IpcChannels.APP_VERSIONS_REMOVE]: { args: [id: string]; result: boolean }
  [IpcChannels.APP_VERSIONS_REFRESH]: { args: [connectionId: string]; result: AppVersion[] }
  [IpcChannels.CONNECTION_METRICS_READ]: {
    args: [connectionId: string]
    result: ServerMetrics
  }
  [IpcChannels.CONNECTION_HEALTH_EVENTS_LIST]: {
    args: [connectionId: string, limit?: number]
    result: ConnectionHealthEvent[]
  }
  [IpcChannels.CONNECTION_HEALTH_EVENTS_LIST_RECENT]: {
    args: [limit?: number]
    result: ConnectionHealthEvent[]
  }

  [IpcChannels.VPN_LIST]: { args: []; result: VpnProfile[] }
  [IpcChannels.VPN_GET]: { args: [id: string]; result: VpnProfile | null }
  [IpcChannels.VPN_CREATE]: { args: [input: CreateVpnProfileInput]; result: VpnProfile }
  [IpcChannels.VPN_UPDATE]: { args: [id: string, input: UpdateVpnProfileInput]; result: VpnProfile }
  [IpcChannels.VPN_DELETE]: { args: [id: string]; result: undefined }
  [IpcChannels.VPN_IMPORT_OVPN]: { args: [input: ImportOvpnInput]; result: OvpnImportResult }
  [IpcChannels.VPN_SET_SECRET]: { args: [input: SetVpnSecretInput]; result: VpnSecretStatus }
  [IpcChannels.VPN_SECRET_STATUS]: { args: [id: string]; result: VpnSecretStatus }
  [IpcChannels.VPN_CONNECT]: { args: [input: VpnConnectInput]; result: VpnState }
  [IpcChannels.VPN_DISCONNECT]: { args: [id: string]; result: VpnState }
  [IpcChannels.VPN_STATUS]: { args: []; result: VpnState[] }
  [IpcChannels.VPN_LOGS]: { args: [id: string]; result: string[] }
  [IpcChannels.VPN_HISTORY]: { args: [id: string, limit?: number]; result: VpnHistoryEntry[] }
  [IpcChannels.VPN_CHECK_CONFLICTS]: { args: [id: string]; result: VpnConflict[] }
  [IpcChannels.VPN_PLATFORM_SUPPORT]: { args: []; result: VpnPlatformSupport }
  [IpcChannels.VPN_LINK_GET]: { args: [input: VpnLinkTarget]; result: string | null }
  [IpcChannels.VPN_LINK_SET]: { args: [input: SetVpnLinkInput]; result: undefined }
  [IpcChannels.VPN_HELPER_STATUS]: { args: []; result: VpnHelperStatus }
  [IpcChannels.VPN_HELPER_INSTALL]: { args: []; result: VpnHelperStatus }
  [IpcChannels.VPN_HELPER_UNINSTALL]: { args: []; result: VpnHelperStatus }
  [IpcChannels.VPN_PREPARE_ACCESS]: { args: [accessId: string]; result: VpnState | null }
  [IpcChannels.CONTAINERS_STATUS]: { args: []; result: ContainerEngineStatus }
  [IpcChannels.CONTAINERS_LIST]: { args: []; result: ContainerResult<ContainerListing> }
  [IpcChannels.CONTAINERS_STATS]: { args: []; result: ContainerResult<ContainerStats[]> }
  [IpcChannels.CONTAINERS_ACT]: {
    args: [input: ContainerActionInput]
    result: ContainerResult<null>
  }
  [IpcChannels.CONTAINERS_SET_MEMORY_LIMIT]: {
    args: [input: ContainerMemoryLimitInput]
    result: ContainerResult<null>
  }
  [IpcChannels.CONTAINERS_REMOVE_STALE]: {
    args: []
    result: ContainerResult<{ removed: number; failed: number }>
  }
  [IpcChannels.CONTAINERS_LOGS_OPEN]: {
    args: [containerId: string, requestId: string]
    result: ContainerLogsOpenResult
  }
  [IpcChannels.CONTAINERS_LOGS_CLOSE]: { args: [streamId: string]; result: undefined }
}

/** West asks North to open a server, or to offer a workflow on it. Without a workflow, opens SSH. */
export type WestRequest = {
  workspaceId: string
  connectionId: string
  workflowId: string | null
}

/** The West that can be installed from here. The size is in bytes. */
export type WestOffer = { version: string; size: number }
/** changed: what arrived is not the published file. */
export type WestInstallFailure = 'cancelled' | 'download' | 'changed' | 'space' | 'install' | 'open'
export type WestInstallResult = { ok: true } | { ok: false; reason: WestInstallFailure }

/** When the person allowed the West IDE to list the clients, or null. */
export type WestLinkState = { since: string | null }

/** Tray hint and the rest of the main process need the renderer's language. */
export type AppLocale = 'pt-BR' | 'en' | 'es'

export type CloseToTrayState = { enabled: boolean; locked: boolean }

export type InvokeChannel = keyof IpcInvokeMap

export type InvokeArgs<C extends InvokeChannel> = IpcInvokeMap[C]['args']
export type InvokeResult<C extends InvokeChannel> = IpcInvokeMap[C]['result']

/** API tipada exposta ao renderer via contextBridge. */
export type WindowState = {
  /** North draws minimize/maximize/close (Windows, and Linux without the system title bar). */
  customControls: boolean
  /** Maximized or full screen. */
  maximized: boolean
}

export interface NorthApi {
  getVersion: () => Promise<string>
  /** Opens the West IDE. When it is not installed, returns the version to offer. */
  openWest: () => Promise<WestOffer | null>
  /** Downloads, checks, installs and opens what openWest offered. */
  installWest: () => Promise<WestInstallResult>
  /** Only stops the download: an installation that started goes to the end. */
  cancelWest: () => Promise<void>
  onWestProgress: (listener: (percent: number) => void) => () => void
  westLink: {
    get: () => Promise<WestLinkState>
    /** West stops seeing the clients at once. */
    remove: () => Promise<WestLinkState>
    /** What West asked, once. */
    take: () => Promise<WestRequest | null>
    onRequested: (listener: () => void) => () => void
  }
  getIdentity: () => Promise<AppIdentity>
  setTheme: (theme: ThemePreference) => Promise<void>
  getLaunchAtLogin: () => Promise<boolean>
  setLaunchAtLogin: (enabled: boolean) => Promise<boolean>
  getCloseToTray: () => Promise<CloseToTrayState>
  setCloseToTray: (enabled: boolean) => Promise<CloseToTrayState>
  setLocale: (locale: AppLocale) => Promise<void>
  getVpnNotifications: () => Promise<boolean>
  setVpnNotifications: (enabled: boolean) => Promise<boolean>
  /** Linux: system title bar instead of North's (takes effect after restarting). */
  getNativeTitleBar: () => Promise<boolean>
  setNativeTitleBar: (enabled: boolean) => Promise<boolean>
  /** The window that is asking; only acts on windows where North draws the buttons. */
  window: {
    getState: () => Promise<WindowState>
    minimize: () => Promise<void>
    toggleMaximize: () => Promise<void>
    /** Same path as the system close button (may hide to the tray). */
    close: () => Promise<void>
    onStateChanged: (listener: (state: WindowState) => void) => () => void
  }
  listExternalEditors: () => Promise<{ editors: ExternalEditor[] }>
  saveExternalEditors: (input: SaveExternalEditorsInput) => Promise<SaveExternalEditorsResult>
  pickExecutable: () => Promise<string | null>
  workspaces: {
    list: () => Promise<Workspace[]>
    /** Points main's repositories at this workspace; the renderer calls it on route change. */
    activate: (id: string) => Promise<Workspace>
    /** Reads a North Server's name and sign-in modes before asking for credentials. */
    probe: (serverUrl: string) => Promise<OrganizationServerInfo>
    /** Signs in (tokens stay in main) and saves the organization; signing in again reuses it. */
    addOrganization: (input: AddOrganizationInput) => Promise<Workspace>
    /** Stops waiting for the Microsoft sign-in in the browser. */
    cancelSignIn: () => Promise<void>
    /** Clients/environments/groups of another workspace, to pick where a copy lands. */
    copyTargets: (workspaceId: string) => Promise<CopyTargetTree>
    /** "Copiar para workspace…": a new, unlinked copy (passwords only when asked). */
    copy: (input: CopyToWorkspaceInput) => Promise<CopyToWorkspaceReport>
    /** Signs out and forgets an organization (never the personal workspace). */
    remove: (id: string) => Promise<void>
    /** Role and project grants in the active workspace, to hide what the user cannot do. */
    access: () => Promise<WorkspaceAccess>
    /** Pushes from an organization's server (inventory/access changed, signed out). */
    onEvent: (listener: (event: WorkspaceEvent) => void) => () => void
  }
  clients: {
    list: () => Promise<Client[]>
    get: (id: string) => Promise<Client | null>
    create: (input: CreateClientInput) => Promise<Client>
    update: (id: string, input: UpdateClientInput) => Promise<Client>
    delete: (id: string) => Promise<void>
  }
  environments: {
    list: (clientId?: string) => Promise<Environment[]>
    get: (id: string) => Promise<Environment | null>
    create: (input: CreateEnvironmentInput) => Promise<Environment>
    update: (id: string, input: UpdateEnvironmentInput) => Promise<Environment>
    delete: (id: string) => Promise<void>
  }
  groups: {
    list: (environmentId?: string) => Promise<Group[]>
    get: (id: string) => Promise<Group | null>
    create: (input: CreateGroupInput) => Promise<Group>
    update: (id: string, input: UpdateGroupInput) => Promise<Group>
    delete: (id: string) => Promise<void>
  }
  connections: {
    list: (filter?: ListConnectionsFilter) => Promise<Connection[]>
    get: (id: string) => Promise<Connection | null>
    create: (input: CreateConnectionInput) => Promise<Connection>
    update: (id: string, input: UpdateConnectionInput) => Promise<Connection>
    delete: (id: string) => Promise<void>
    toggleFavorite: (id: string) => Promise<Connection>
    duplicate: (id: string) => Promise<Connection>
    /** Remote directory favorites for this connection. Local only; not part of the connection row. */
    listDirectoryFavorites: (connectionId: string) => Promise<string[]>
    addDirectoryFavorite: (
      connectionId: string,
      path: string
    ) => Promise<DirectoryFavoriteAddResult>
    removeDirectoryFavorite: (connectionId: string, path: string) => Promise<void>
  }
  accesses: {
    list: (filter?: ListAccessesFilter) => Promise<Access[]>
    get: (id: string) => Promise<Access | null>
    create: (input: CreateAccessInput) => Promise<Access>
    update: (id: string, input: UpdateAccessInput) => Promise<Access>
    delete: (id: string) => Promise<void>
    toggleFavorite: (id: string) => Promise<Access>
  }
  tags: {
    list: () => Promise<Tag[]>
    create: (input: CreateTagInput) => Promise<Tag>
    update: (id: string, input: UpdateTagInput) => Promise<Tag>
    delete: (id: string) => Promise<void>
    setForConnection: (input: SetConnectionTagsInput) => Promise<Tag[]>
    listForConnection: (connectionId: string) => Promise<Tag[]>
    setForAccess: (input: SetAccessTagsInput) => Promise<Tag[]>
    listForAccess: (accessId: string) => Promise<Tag[]>
  }
  history: {
    list: (filter?: ListHistoryFilter) => Promise<ConnectionHistoryEntry[]>
    record: (input: RecordConnectionInput) => Promise<ConnectionHistoryEntry>
  }
  search: {
    index: () => Promise<SearchIndexItem[]>
  }
  vault: {
    setSecret: (input: SetSecretInput) => Promise<string>
    deleteSecret: (credentialRef: string) => Promise<void>
    hasSecret: (credentialRef: string) => Promise<boolean>
    isAvailable: () => Promise<boolean>
    revealSecret: (input: RevealSecretInput) => Promise<string>
    /**
     * Best-effort reveal of a connection's stored secret (sudo password if
     * saved, else the login password) — null if nothing is stored. Powers
     * "Colar senha salva" in the terminal context menu; never round-trips
     * through the OS clipboard.
     */
    revealConnectionSecret: (connectionId: string) => Promise<string | null>
  }
  sessions: {
    /**
     * Opens a session. The MessagePort MUST be received via `onPort` (argument to a
     * renderer callback) — returning MessagePort through contextBridge yields a dead port.
     */
    open: (
      connectionId: string,
      onPort: (port: MessagePort) => void,
      as?: 'sftp'
    ) => Promise<SessionDescriptor>
    openAccess: (accessId: string) => Promise<SessionDescriptor>
    /** Opens a local shell (no host, no credentials) — same MessagePort caveat as `open`. */
    openLocal: (onPort: (port: MessagePort) => void) => Promise<SessionDescriptor>
    /** Opens an agent workspace's shell (cwd = worktree, initial command = agent CLI). */
    openAgentWorkspace: (
      workspaceId: string,
      onPort: (port: MessagePort) => void
    ) => Promise<SessionDescriptor>
    close: (sessionId: string) => Promise<void>
    list: () => Promise<SessionDescriptor[]>
    respondHostKey: (response: HostKeyResponse) => Promise<void>
    /** Best-effort Claude Code context/token usage — null unless it's a `claude` agent session. */
    getClaudeUsage: (sessionId: string) => Promise<ClaudeUsage | null>
    /**
     * Stat a path on the SSH client that already owns this terminal.
     * `absolute` resolves `~` from the login directory and is null when stat did not succeed.
     */
    classifyPath: (input: ClassifyPathArgs) => Promise<ClassifyPathResult>
    /**
     * List one directory on the SSH client that already owns this terminal.
     * `reason` is the only failure detail — ssh2 errors stay in the main process.
     */
    listDirectory: (input: ListDirectoryArgs) => Promise<ListDirectoryResult>
    /** Quoted `cd` on this terminal. `pending` means the prompt was busy. */
    changeDirectory: (input: SessionPathInput) => Promise<ChangeDirectoryResult>
    cancelDirectoryChange: (input: SessionIdInput) => Promise<void>
    /** Login directory of this SSH session. Does not write to the shell. */
    home: (input: SessionIdInput) => Promise<SessionHomeResult>
    mkdir: (input: SessionPathInput) => Promise<SessionMutateResult>
    rename: (input: SessionRenameInput) => Promise<SessionMutateResult>
    delete: (input: SessionPathInput) => Promise<SessionMutateResult>
    /** Opens a folder dialog in the main process and downloads into it. */
    download: (input: SessionDownloadInput) => Promise<SessionTransferResult>
    /**
     * Uploads into the OSC 7 folder. Without `localPaths`, the main opens the file dialog.
     */
    upload: (input: SessionUploadInput) => Promise<SessionTransferResult>
    /** Terminal stdin (IPC — reliable under sandbox). */
    write: (sessionId: string, data: number[]) => void
    resize: (sessionId: string, cols: number, rows: number) => void
    ready: (sessionId: string) => void
    onStdout: (
      listener: (payload: { sessionId: string; message: SessionPortMessage }) => void
    ) => () => void
    onStateChanged: (listener: (session: SessionDescriptor) => void) => () => void
    onHostKeyPrompt: (listener: (prompt: HostKeyPrompt) => void) => () => void
  }
  logFollows: {
    list: () => Promise<LogFollowSnapshot[]>
    start: (input: LogFollowStartInput) => Promise<LogFollowStartResult>
    /** Bytes already produced, so the view can paint history before live chunks. */
    replay: (followId: string) => Promise<LogFollowReplay | null>
    stop: (followId: string) => Promise<void>
    retry: (followId: string) => Promise<LogFollowSnapshot | null>
    popOut: (followId: string) => Promise<LogFollowSnapshot | null>
    dock: (followId: string) => Promise<LogFollowSnapshot | null>
    onChanged: (listener: (follows: LogFollowSnapshot[]) => void) => () => void
    onData: (listener: (chunk: LogFollowChunk) => void) => () => void
    onReset: (listener: (followId: string) => void) => () => void
  }
  fs: {
    list: (input: FsListInput) => Promise<RemoteEntry[]>
    mkdir: (input: FsPathInput) => Promise<void>
    rename: (input: FsRenameInput) => Promise<void>
    delete: (input: FsPathInput) => Promise<void>
    download: (input: FsDownloadInput) => Promise<TransferHandle>
    upload: (input: FsUploadInput) => Promise<TransferHandle>
    cancel: (input: FsCancelInput) => Promise<void>
    home: (sessionId: string) => Promise<string>
    editOpen: (input: FsEditOpenInput) => Promise<FsEditOpenResult>
    editSave: (input: FsEditSaveInput) => Promise<FsEditSaveResult>
    editClose: (input: FsEditCloseInput) => Promise<void>
    onEditUploaded: (listener: (notice: FsEditNotice) => void) => () => void
    onEditFailed: (listener: (notice: FsEditNotice) => void) => () => void
    onProgress: (listener: (progress: TransferProgress) => void) => () => void
    getPathForFile: (file: File) => string
  }
  localFs: {
    info: () => Promise<LocalFsInfo>
    list: (input: LocalFsPathInput) => Promise<RemoteEntry[]>
    mkdir: (input: LocalFsPathInput) => Promise<void>
    rename: (input: LocalFsRenameInput) => Promise<void>
    delete: (input: LocalFsPathInput) => Promise<void>
    open: (input: LocalFsPathInput) => Promise<void>
  }
  serial: {
    listPorts: () => Promise<SerialPortInfo[]>
  }
  db: {
    test: (input: DatabaseTestInput) => Promise<DatabaseTestResult>
    introspect: (input: DbIntrospectInput) => Promise<DatabaseIntrospection>
    query: (input: DbQueryInput) => Promise<DatabaseQueryResult>
    cancel: (input: DbCancelInput) => Promise<void>
    txState: (input: DbTxStateInput) => Promise<DatabaseTxState>
    setAutoCommit: (input: DbSetAutoCommitInput) => Promise<DatabaseTxState>
    commit: (input: DbCommitInput) => Promise<DatabaseTxState>
    rollback: (input: DbRollbackInput) => Promise<DatabaseTxState>
    pickFile: () => Promise<string | null>
    export: (input: DbExportInput) => Promise<DbExportResult>
  }
  stats: {
    overview: () => Promise<StatsOverview>
  }
  inventory: {
    export: () => Promise<{ canceled: boolean; filePath: string | null }>
    import: () => Promise<{ canceled: boolean; report: ImportReport | null }>
    importCsv: (options: {
      allowSecrets: boolean
    }) => Promise<{ canceled: boolean; report: ImportReport | null }>
    downloadCsvTemplate: () => Promise<{ canceled: boolean; filePath: string | null }>
  }
  updates: {
    check: () => Promise<UpdateStatus>
    getStatus: () => Promise<UpdateStatus>
    install: () => Promise<void>
    setChannel: (channel: UpdateChannel) => Promise<UpdateStatus>
    onAvailable: (listener: (info: { version: string }) => void) => () => void
    onStatusChanged: (listener: (status: UpdateStatus) => void) => () => void
  }
  workflows: {
    list: (groupId: string) => Promise<Workflow[]>
    get: (id: string) => Promise<Workflow | null>
    create: (input: CreateWorkflowInput) => Promise<Workflow>
    copy: (input: CopyWorkflowInput) => Promise<Workflow[]>
    update: (id: string, input: UpdateWorkflowInput) => Promise<Workflow>
    delete: (id: string) => Promise<void>
    listVariables: (groupId: string) => Promise<GroupVariable[]>
    createVariable: (input: CreateGroupVariableInput) => Promise<GroupVariable>
    updateVariable: (id: string, input: UpdateGroupVariableInput) => Promise<GroupVariable>
    deleteVariable: (id: string) => Promise<void>
    listRuns: (groupId: string, limit?: number) => Promise<WorkflowRun[]>
    getRun: (id: string) => Promise<WorkflowRun | null>
    run: (input: StartWorkflowRunInput) => Promise<WorkflowRun>
    respond: (input: WorkflowRunRespondInput) => Promise<void>
    cancel: (runId: string) => Promise<void>
    listConnectionSecrets: (connectionId: string) => Promise<ConnectionSecret[]>
    setConnectionSecret: (input: SetConnectionSecretInput) => Promise<ConnectionSecret>
    deleteConnectionSecret: (connectionId: string, kind: string) => Promise<void>
    /** Ad-hoc `git fetch --tags` + list on the connection's host — powers a select input's live tag dropdown. */
    /** `workflowId` resolves `{{VARS}}` in the path (workflow defaults + group variables). */
    listGitTags: (
      connectionId: string,
      repositoryPath: string,
      workflowId?: string
    ) => Promise<string[]>
    onRunEvent: (
      listener: (payload: { runId: string; event: WorkflowRunEvent }) => void
    ) => () => void
  }
  api: {
    send: (input: ApiSendInput) => Promise<ApiSendResult>
    cancel: (input: ApiCancelInput) => Promise<void>
    /** Native file picker for request bodies; returns local paths (empty if cancelled). */
    pickFiles: (options: { multiple: boolean }) => Promise<string[]>
    historyList: (input: ApiHistoryListInput) => Promise<ApiRequestHistoryEntry[]>
    collectionList: (filter?: ApiCollectionListFilter) => Promise<ApiCollection[]>
    collectionCreate: (input: CreateApiCollectionInput) => Promise<ApiCollection>
    collectionUpdate: (id: string, input: UpdateApiCollectionInput) => Promise<ApiCollection>
    collectionDelete: (id: string) => Promise<void>
    collectionDuplicate: (id: string) => Promise<ApiCollection>
    collectionImport: (input: ApiCollectionImportInput) => Promise<ApiCollectionImportResult>
    collectionExport: (id: string) => Promise<ApiCollectionExportResult>
    folderList: (collectionId: string) => Promise<ApiFolder[]>
    folderCreate: (input: CreateApiFolderInput) => Promise<ApiFolder>
    folderUpdate: (id: string, input: UpdateApiFolderInput) => Promise<ApiFolder>
    folderDelete: (id: string) => Promise<void>
    requestList: (collectionId: string) => Promise<ApiRequest[]>
    requestCreate: (input: CreateApiRequestInput) => Promise<ApiRequest>
    requestUpdate: (id: string, input: UpdateApiRequestInput) => Promise<ApiRequest>
    requestDelete: (id: string) => Promise<void>
    requestDuplicate: (id: string) => Promise<ApiRequest>
    requestMove: (input: MoveApiRequestInput) => Promise<ApiRequest>
    variableList: (accessId: string) => Promise<ApiVariablePublic[]>
    variableSet: (input: SetApiVariableInput) => Promise<ApiVariablePublic>
    variableDelete: (id: string) => Promise<void>
    presetList: () => Promise<ApiPreset[]>
    presetCreate: (input: CreateApiPresetInput) => Promise<ApiPreset>
    presetUpdate: (id: string, input: UpdateApiPresetInput) => Promise<ApiPreset>
    presetDelete: (id: string) => Promise<void>
  }
  agentWorkspaces: {
    list: () => Promise<AgentWorkspace[]>
    create: (input: CreateAgentWorkspaceInput) => Promise<AgentWorkspace>
    update: (id: string, input: UpdateAgentWorkspaceInput) => Promise<AgentWorkspace>
    delete: (id: string) => Promise<void>
    /** Native folder picker for choosing the git repo. */
    pickRepo: () => Promise<string | null>
    /**
     * Whether `branch` already exists locally in `repoPath`, and — if it's
     * currently checked out somewhere (main working tree or another
     * worktree) — the path that's using it, so `git worktree add` would
     * fail. Used to warn before creating instead of only after git refuses.
     */
    checkBranch: (repoPath: string, branch: string) => Promise<AgentWorkspaceBranchStatus>
    /** Lines and files the task changed, and whether it already reached the base branch. Null if the worktree is gone. */
    stats: (id: string) => Promise<AgentWorkspaceStats | null>
    /** Patch the task made against its base branch. Null if the worktree is gone. */
    diff: (id: string) => Promise<AgentWorkspaceDiff | null>
  }
  agentBoardColumns: {
    list: () => Promise<AgentBoardColumn[]>
    create: (input: CreateAgentBoardColumnInput) => Promise<AgentBoardColumn>
    update: (id: string, input: UpdateAgentBoardColumnInput) => Promise<AgentBoardColumn>
    delete: (id: string) => Promise<void>
  }
  environmentUpdates: {
    /** Git-tracked workflow update history for an environment, newest first. */
    list: (environmentId: string, limit?: number) => Promise<EnvironmentUpdate[]>
    /** Global feed across every environment — powers the Dashboard widget. */
    listRecent: (limit?: number) => Promise<EnvironmentUpdate[]>
    /** Save dialog for a release-notes image rendered in the renderer (PNG bytes only). */
    saveReleaseNotes: (
      png: Uint8Array,
      suggestedName: string
    ) => Promise<{ canceled: boolean; filePath: string | null }>
  }
  terminal: {
    /**
     * Writes a pasted clipboard image to a temp file and returns its path —
     * a pty only accepts a byte stream, so "pasting an image" means typing
     * its file path, same as iTerm2/Terminal.app do.
     */
    pasteImage: (bytes: Uint8Array, mimeType: string) => Promise<string>
  }
  /** Local SSH port forwards (ADR 0023), listening only on 127.0.0.1. */
  tunnels: {
    list: () => Promise<TunnelState[]>
    start: (spec: TunnelSpec) => Promise<TunnelState>
    stop: (id: string) => Promise<void>
    onChanged: (listener: () => void) => () => void
  }
  /** CI/CD pipelines run by this app (REC-029, ADR 0024). Secret values never come back. */
  pipelines: {
    list: () => Promise<Pipeline[]>
    save: (input: SavePipelineInput) => Promise<Pipeline>
    delete: (id: string) => Promise<boolean>
    setSecret: (input: SetPipelineSecretInput) => Promise<Pipeline>
    run: (input: RunPipelineInput) => Promise<PipelineRun>
    approve: (input: ApprovePipelineRunInput) => Promise<boolean>
    cancel: (runId: string) => Promise<boolean>
    runs: (pipelineId: string) => Promise<PipelineRun[]>
    lastRuns: () => Promise<PipelineRun[]>
    runDetail: (runId: string) => Promise<PipelineRunDetail | null>
    /** Names for `runs-on` autocomplete. */
    connections: () => Promise<Array<{ id: string; name: string }>>
    onRunEvent: (listener: (payload: PipelineRunEventPayload) => void) => () => void
  }
  /**
   * Which tag/commit a git checkout on a server is on, per connection
   * (REC-029). Shared with the organization in an organization workspace.
   */
  appVersions: {
    list: (connectionId?: string) => Promise<AppVersion[]>
    add: (input: CreateAppVersionInput) => Promise<AppVersion>
    remove: (id: string) => Promise<boolean>
    /** Reads every watched folder of the connection over SSH (behind its VPN) and records it. */
    refresh: (connectionId: string) => Promise<AppVersion[]>
  }
  connectionMonitors: {
    /** Every connection with monitoring configured — enabled or not. */
    list: () => Promise<ConnectionMonitor[]>
    setEnabled: (connectionId: string, enabled: boolean) => Promise<ConnectionMonitor>
    /** Disk, memory and load of an SSH server, read now over SSH (read-only commands). */
    readMetrics: (connectionId: string) => Promise<ServerMetrics>
    /** Status-transition history for one connection, newest first. */
    listEvents: (connectionId: string, limit?: number) => Promise<ConnectionHealthEvent[]>
    /** Global transition feed across every connection — powers the Dashboard widget. */
    listRecentEvents: (limit?: number) => Promise<ConnectionHealthEvent[]>
    /** Live push on every status transition, so the UI dot updates without polling. */
    onHealthChanged: (
      listener: (change: { connectionId: string; status: ConnectionHealthStatus }) => void
    ) => () => void
  }
  /** VPN profiles + tunnels (ADR 0017). Results never carry secrets. */
  vpn: {
    list: () => Promise<VpnProfile[]>
    get: (id: string) => Promise<VpnProfile | null>
    create: (input: CreateVpnProfileInput) => Promise<VpnProfile>
    update: (id: string, input: UpdateVpnProfileInput) => Promise<VpnProfile>
    delete: (id: string) => Promise<void>
    /** Parses an .ovpn (main-side), creates the profile, moves inline keys to the vault. */
    importOvpn: (input: ImportOvpnInput) => Promise<OvpnImportResult>
    /** Empty `secret` deletes it. Returns which secrets are set (never values). */
    setSecret: (input: SetVpnSecretInput) => Promise<VpnSecretStatus>
    secretStatus: (id: string) => Promise<VpnSecretStatus>
    connect: (input: VpnConnectInput) => Promise<VpnState>
    disconnect: (id: string) => Promise<VpnState>
    /** Every profile's tunnel state (hydration); then follow `onStateChanged`. */
    status: () => Promise<VpnState[]>
    /** Ring buffer (2000 lines), already redacted. */
    logs: (id: string) => Promise<string[]>
    history: (id: string, limit?: number) => Promise<VpnHistoryEntry[]>
    checkConflicts: (id: string) => Promise<VpnConflict[]>
    platformSupport: () => Promise<VpnPlatformSupport>
    /** VPN a Client/Environment brings up for its sessions (null = none). */
    getLink: (input: VpnLinkTarget) => Promise<string | null>
    setLink: (input: SetVpnLinkInput) => Promise<void>
    /** Brings up the VPN an Access resolves to (own, Environment, Client) before opening its URL. */
    prepareAccess: (accessId: string) => Promise<VpnState | null>
    /** Passwordless-connect helper: installed once with one admin prompt (macOS/Linux). */
    helperStatus: () => Promise<VpnHelperStatus>
    installHelper: () => Promise<VpnHelperStatus>
    uninstallHelper: () => Promise<VpnHelperStatus>
    /** Drop events whose `version` is lower than the last seen for that profile. */
    onStateChanged: (listener: (state: VpnState) => void) => () => void
  }
  containers: {
    /** Detects the local engine and pings the daemon. */
    status: () => Promise<ContainerEngineStatus>
    list: () => Promise<ContainerResult<ContainerListing>>
    stats: () => Promise<ContainerResult<ContainerStats[]>>
    act: (input: ContainerActionInput) => Promise<ContainerResult<null>>
    setMemoryLimit: (input: ContainerMemoryLimitInput) => Promise<ContainerResult<null>>
    removeStale: () => Promise<ContainerResult<{ removed: number; failed: number }>>
    /**
     * Follows a container's logs on a dedicated MessagePort (`ContainerLogMessage`s).
     * `close` (or closing the port) kills the underlying `docker logs -f`.
     */
    openLogs: (
      containerId: string,
      onMessage: (message: ContainerLogMessage) => void
    ) => Promise<{ ok: true; close: () => void } | { ok: false; code: ContainerErrorCode }>
  }
}
