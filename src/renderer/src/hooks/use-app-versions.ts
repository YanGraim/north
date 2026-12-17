import { queryKeys } from '@renderer/lib/query-keys'
import type { CreateAppVersionInput } from '@shared/types'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

/** Watched git folders and the tag/commit each server is on (REC-029). */
export function useAppVersions() {
  return useQuery({
    queryKey: queryKeys.appVersions,
    queryFn: () => window.north.appVersions.list()
  })
}

export function useAddAppVersion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateAppVersionInput) => window.north.appVersions.add(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.appVersions })
  })
}

export function useRemoveAppVersion() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => window.north.appVersions.remove(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.appVersions })
  })
}

/** Reads the connection's folders over SSH now (raising its VPN if needed). */
export function useRefreshAppVersions() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (connectionId: string) => window.north.appVersions.refresh(connectionId),
    onSettled: () => void qc.invalidateQueries({ queryKey: queryKeys.appVersions })
  })
}
