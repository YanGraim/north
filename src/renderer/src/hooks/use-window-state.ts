import { queryKeys } from '@renderer/lib/query-keys'
import type { WindowState } from '@shared/ipc'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

/** Who draws the window buttons, and whether the window is maximized. */
export function useWindowState(): WindowState | undefined {
  const queryClient = useQueryClient()
  const { data } = useQuery({
    queryKey: queryKeys.app.windowState,
    queryFn: () => window.north.window.getState()
  })
  useEffect(
    () =>
      window.north.window.onStateChanged((state) =>
        queryClient.setQueryData(queryKeys.app.windowState, state)
      ),
    [queryClient]
  )
  return data
}
