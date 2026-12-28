import type { Migration } from '../migrate'
import { migration001InitialSchema } from './001-initial-schema'
import { migration002Credentials } from './002-credentials'
import { migration003KnownHosts } from './003-known-hosts'
import { migration004Accesses } from './004-accesses'
import { migration005EnvironmentColor } from './005-environment-color'
import { migration006Workflows } from './006-workflows'
import { migration007AccessHistory } from './007-access-history'
import { migration008ApiClient } from './008-api-client'
import { migration009ApiCollectionsClient } from './009-api-collections-client'
import { migration010ApiEnvironmentEnabled } from './010-api-environment-enabled'
import { migration011ApiPresets } from './011-api-presets'
import { migration012AgentWorkspaces } from './012-agent-workspaces'
import { migration013EnvironmentUpdates } from './013-environment-updates'
import { migration014ApiRequestDescription } from './014-api-request-description'
import { migration015ConnectionHealth } from './015-connection-health'
import { migration016Vpn } from './016-vpn'
import { migration017Workspaces } from './017-workspaces'
import { migration018WorkspaceSessions } from './018-workspace-sessions'
import { migration019ConnectionAgentForward } from './019-connection-agent-forward'
import { migration020ConnectionStartupDirectory } from './020-connection-startup-directory'
import { migration021ConnectionLogFiles } from './021-connection-log-files'
import { migration022ConnectionDirectoryFavorites } from './022-connection-directory-favorites'
import { migration023OrganizationVpnLinks } from './023-organization-vpn-links'
import { migration024OrganizationWorkflowRuns } from './024-organization-workflow-runs'
import { migration025WorkspaceVpns } from './025-workspace-vpns'
import { migration026OrganizationKeyPaths } from './026-organization-key-paths'
import { migration027EnvironmentUpdateTag } from './027-environment-update-tag'
import { migration028Pipelines } from './028-pipelines'
import { migration029ConnectionTeleport } from './029-connection-teleport'
import { migration030ConnectionTeleportAuth } from './030-connection-teleport-auth'

/** Ordered list of schema migrations. Append new ones; never reorder or reuse versions. */
export const migrations: Migration[] = [
  migration001InitialSchema,
  migration002Credentials,
  migration003KnownHosts,
  migration004Accesses,
  migration005EnvironmentColor,
  migration006Workflows,
  migration007AccessHistory,
  migration008ApiClient,
  migration009ApiCollectionsClient,
  migration010ApiEnvironmentEnabled,
  migration011ApiPresets,
  migration012AgentWorkspaces,
  migration013EnvironmentUpdates,
  migration014ApiRequestDescription,
  migration015ConnectionHealth,
  migration016Vpn,
  migration017Workspaces,
  migration018WorkspaceSessions,
  migration019ConnectionAgentForward,
  migration020ConnectionStartupDirectory,
  migration021ConnectionLogFiles,
  migration022ConnectionDirectoryFavorites,
  migration023OrganizationVpnLinks,
  migration024OrganizationWorkflowRuns,
  migration025WorkspaceVpns,
  migration026OrganizationKeyPaths,
  migration027EnvironmentUpdateTag,
  migration028Pipelines,
  migration029ConnectionTeleport,
  migration030ConnectionTeleportAuth
]
