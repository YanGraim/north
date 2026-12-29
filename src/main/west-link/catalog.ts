import { type Connection, LOCAL_WORKSPACE_ID, type Workspace } from '@shared/types'
import type { WorkspaceDataSource } from '../workspaces/workspace-registry'

/** What West may know about a client. Notes and VPNs are never here. */
export type LinkedClient = { id: string; name: string; color: string | null }
export type LinkedWorkspace = {
  id: string
  name: string
  organization: boolean
  /** False when the person is signed out, or the server does not answer. */
  available: boolean
  clients: LinkedClient[]
}
/** Only names: the address, the user and the password stay in North. */
export type LinkedServer = {
  id: string
  name: string
  environment: string
  group: string
  workflows: { id: string; name: string }[]
}
export type WestCatalog = {
  workspaces(): Promise<LinkedWorkspace[]>
  /** Null when the client is not there, or the person cannot see it. */
  servers(workspaceId: string, clientId: string): Promise<LinkedServer[] | null>
  /** Whether the person can still open this server, and run this workflow on it. */
  exists(workspaceId: string, serverId: string, workflowId: string | null): Promise<boolean>
}

const ORGANIZATION_MS = 6_000

async function within<T>(work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined
  const late = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('organization timeout')), ORGANIZATION_MS)
  })
  try {
    return await Promise.race([work, late])
  } finally {
    clearTimeout(timer)
  }
}

const isServer = ({ protocol }: Connection): boolean => protocol === 'ssh'

/** Reads any workspace without changing the one on the screen. */
export function createWestCatalog(registry: {
  list(): Workspace[]
  sourceOf(id: string): Promise<WorkspaceDataSource>
}): WestCatalog {
  const describe = async ({ id, name, kind }: Workspace): Promise<LinkedWorkspace> => {
    const workspace = { id, name, organization: kind === 'organization' }
    try {
      const source = await within(registry.sourceOf(id))
      const clients = await within(source.inventory.clients.list())
      return {
        ...workspace,
        available: true,
        clients: clients.map((client) => ({
          id: client.id,
          name: client.name,
          color: client.color
        }))
      }
    } catch (error) {
      // The personal workspace has no reason to fail: hiding it would look like an empty list.
      if (id === LOCAL_WORKSPACE_ID) throw error
      return { ...workspace, available: false, clients: [] }
    }
  }

  return {
    workspaces: () => Promise.all(registry.list().map(describe)),

    async servers(workspaceId, clientId) {
      const { inventory, workflows } = await registry.sourceOf(workspaceId)
      if (!(await inventory.clients.get(clientId))) return null
      const environments = await inventory.environments.list(clientId)
      const found = await Promise.all(
        environments.map(async (environment) => {
          const [groups, connections] = await Promise.all([
            inventory.groups.list(environment.id),
            inventory.connections.list({ environmentId: environment.id })
          ])
          return Promise.all(
            groups.map(async (group) => {
              const servers = connections.filter(
                (connection) => connection.groupId === group.id && isServer(connection)
              )
              if (!servers.length) return []
              // Who only received one connection does not see the workflows of the group.
              const actions = await workflows.workflows.listByGroup(group.id).catch(() => [])
              return servers.map(({ id, name }) => ({
                id,
                name,
                environment: environment.name,
                group: group.name,
                workflows: actions.map((workflow) => ({ id: workflow.id, name: workflow.name }))
              }))
            })
          )
        })
      )
      return found.flat(2)
    },

    async exists(workspaceId, serverId, workflowId) {
      const { inventory, workflows } = await registry.sourceOf(workspaceId)
      const connection = await inventory.connections.get(serverId)
      if (!connection || !isServer(connection)) return false
      if (workflowId === null) return true
      return (await workflows.workflows.get(workflowId))?.groupId === connection.groupId
    }
  }
}
