import type { ListAccessesFilter, ListConnectionsFilter, ListHistoryFilter } from '@shared/types'

export const queryKeys = {
  app: {
    version: ['app', 'version'] as const,
    identity: ['app', 'identity'] as const
  },
  workspaces: {
    list: ['workspaces'] as const,
    access: ['workspaces', 'access'] as const,
    serverUpdate: ['workspaces', 'server-update'] as const
  },
  clients: {
    all: ['clients'] as const,
    detail: (id: string) => ['clients', id] as const
  },
  environments: {
    all: ['environments'] as const,
    byClient: (clientId?: string) => ['environments', { clientId }] as const,
    detail: (id: string) => ['environments', id] as const
  },
  groups: {
    all: ['groups'] as const,
    byEnvironment: (environmentId?: string) => ['groups', { environmentId }] as const,
    detail: (id: string) => ['groups', id] as const
  },
  connections: {
    all: ['connections'] as const,
    list: (filter?: ListConnectionsFilter) => ['connections', 'list', filter ?? {}] as const,
    detail: (id: string) => ['connections', id] as const,
    directoryFavorites: (connectionId: string) =>
      ['connections', connectionId, 'directory-favorites'] as const
  },
  accesses: {
    all: ['accesses'] as const,
    list: (filter?: ListAccessesFilter) => ['accesses', 'list', filter ?? {}] as const,
    detail: (id: string) => ['accesses', id] as const
  },
  tags: {
    all: ['tags'] as const,
    forConnection: (connectionId: string) => ['tags', 'connection', connectionId] as const,
    forAccess: (accessId: string) => ['tags', 'access', accessId] as const
  },
  history: {
    list: (filter?: ListHistoryFilter) => ['history', filter ?? {}] as const
  },
  search: {
    index: ['search', 'index'] as const
  },
  stats: {
    overview: ['stats', 'overview'] as const
  },
  serial: {
    ports: ['serial', 'ports'] as const
  },
  vault: {
    available: ['vault', 'available'] as const,
    hasSecret: (credentialRef: string) => ['vault', 'has-secret', credentialRef] as const
  },
  workflows: {
    byGroup: (groupId: string) => ['workflows', 'group', groupId] as const,
    detail: (id: string) => ['workflows', id] as const,
    variables: (groupId: string) => ['workflows', 'variables', groupId] as const,
    runs: (groupId: string) => ['workflows', 'runs', groupId] as const,
    connectionSecrets: (connectionId: string) =>
      ['workflows', 'connection-secrets', connectionId] as const
  },
  api: {
    collections: (scope: string) => ['api', 'collections', scope] as const,
    folders: (collectionId: string) => ['api', 'folders', collectionId] as const,
    requests: (collectionId: string) => ['api', 'requests', collectionId] as const,
    variables: (accessId: string) => ['api', 'variables', accessId] as const,
    history: (accessId: string) => ['api', 'history', accessId] as const,
    presets: () => ['api', 'presets'] as const
  },
  agentWorkspaces: {
    list: () => ['agent-workspaces'] as const,
    stats: (id: string) => ['agent-workspaces', 'stats', id] as const
  },
  agentBoardColumns: {
    list: () => ['agent-board-columns'] as const
  },
  environmentUpdates: {
    list: (environmentId: string) => ['environment-updates', environmentId] as const,
    recent: () => ['environment-updates', 'recent'] as const
  },
  connectionMonitors: {
    list: () => ['connection-monitors'] as const,
    events: (connectionId: string) => ['connection-health-events', connectionId] as const,
    recentEvents: () => ['connection-health-events', 'recent'] as const
  },
  vpn: {
    profiles: ['vpn', 'profiles'] as const,
    status: ['vpn', 'status'] as const,
    secrets: (id: string) => ['vpn', 'secrets', id] as const,
    logs: (id: string) => ['vpn', 'logs', id] as const,
    history: (id: string) => ['vpn', 'history', id] as const,
    platformSupport: ['vpn', 'platform-support'] as const,
    helper: ['vpn', 'helper'] as const,
    link: (target: string, id: string) => ['vpn', 'link', target, id] as const
  },
  containers: {
    status: ['containers', 'status'] as const,
    list: ['containers', 'list'] as const,
    stats: ['containers', 'stats'] as const
  },
  pipelines: {
    list: ['pipelines', 'list'] as const,
    lastRuns: ['pipelines', 'last-runs'] as const,
    connections: ['pipelines', 'connections'] as const,
    runs: (id: string) => ['pipelines', 'runs', id] as const,
    run: (id: string) => ['pipelines', 'run', id] as const
  },
  appVersions: ['app-versions'] as const
}
