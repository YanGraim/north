import { startWorkflowOnConnection } from '@renderer/features/workflows/start-workflow'
import { WorkflowInputsDialog } from '@renderer/features/workflows/WorkflowInputsDialog'
import { useCurrentWorkspace, useWorkspaceId } from '@renderer/hooks/use-workspaces'
import { toastError } from '@renderer/lib/toast'
import { workspacePath } from '@renderer/lib/workspace-paths'
import { openConnectionSession } from '@renderer/stores/sessions-store'
import type { WestRequest } from '@shared/ipc'
import type { Connection, Workflow } from '@shared/types'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { toast } from 'sonner'

/** Survives the change of workspace, which mounts everything again. */
let moving: WestRequest | null = null

/**
 * What the West IDE asked (ADR 0026). Opening a server is the same as clicking on it here. A
 * workflow never starts by itself: the dialog says where it runs and waits for the person.
 */
export function WestRequests(): React.JSX.Element | null {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const workspaceId = useWorkspaceId()
  const workspaceName = useCurrentWorkspace()?.name
  const [offer, setOffer] = useState<{ workflow: Workflow; connection: Connection } | null>(null)
  const busy = useRef(false)

  const handle = useCallback(
    async (request: WestRequest): Promise<void> => {
      const { connectionId, workflowId } = request
      const connection = await window.north.connections.get(connectionId)
      const workflow = workflowId ? await window.north.workflows.get(workflowId) : null
      if (connection?.protocol !== 'ssh' || (workflowId && !workflow)) {
        toast.error(t('west.missing'))
        return
      }
      if (workflow) {
        setOffer({ workflow, connection })
        return
      }
      const { name, protocol, username, host } = connection
      // The tab itself shows a failure to connect.
      void openConnectionSession(connectionId, {
        title: name,
        protocol,
        username: username ?? undefined,
        host
      }).catch(() => undefined)
    },
    [t]
  )

  const check = useCallback(async (): Promise<void> => {
    if (busy.current) return
    busy.current = true
    try {
      const moved = moving
      moving = null
      const request = moved ?? (await window.north.westLink.take())
      if (!request) return
      if (request.workspaceId === workspaceId) await handle(request)
      // Already tried, and it did not open.
      else if (moved) toast.error(t('west.missing'))
      else {
        moving = request
        navigate(workspacePath(request.workspaceId, '/dashboard'))
      }
    } catch (error) {
      toastError(error)
    } finally {
      busy.current = false
    }
  }, [handle, navigate, t, workspaceId])

  useEffect(() => {
    // While one is on the screen, the next waits in main.
    if (offer) return
    void check()
    return window.north.westLink.onRequested(() => void check())
  }, [check, offer])

  if (!offer) return null
  const { workflow, connection } = offer
  return (
    <WorkflowInputsDialog
      workflow={workflow}
      connectionId={connection.id}
      description={t('west.runDescription', { server: connection.name, workspace: workspaceName })}
      open
      onOpenChange={(open) => {
        if (!open) setOffer(null)
      }}
      onConfirm={(inputValues) =>
        startWorkflowOnConnection({ workflow, connectionId: connection.id, inputValues })
      }
    />
  )
}
