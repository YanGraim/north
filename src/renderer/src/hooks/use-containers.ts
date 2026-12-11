import { toast } from '@renderer/components/ui/sonner'
import { queryKeys } from '@renderer/lib/query-keys'
import type {
  ContainerActionInput,
  ContainerEngineStatus,
  ContainerErrorCode,
  ContainerListing,
  ContainerMemoryLimitInput,
  ContainerResult,
  ContainerStats
} from '@shared/types'
import {
  type UseMutationResult,
  type UseQueryResult,
  useMutation,
  useQuery,
  useQueryClient
} from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'

export const STATS_INTERVAL_MS = 3000

/** Rejects with the typed code so callers can translate it. */
export class ContainerError extends Error {
  constructor(readonly code: ContainerErrorCode) {
    super(code)
  }
}

async function unwrap<T>(promise: Promise<ContainerResult<T>>): Promise<T> {
  const result = await promise
  if (!result.ok) throw new ContainerError(result.code)
  return result.value
}

export function codeOf(error: unknown): ContainerErrorCode {
  return error instanceof ContainerError ? error.code : 'UNKNOWN'
}

export function useContainerEngine(): UseQueryResult<ContainerEngineStatus, Error> {
  return useQuery({
    queryKey: queryKeys.containers.status,
    queryFn: () => window.north.containers.status()
  })
}

export function useContainerList(enabled: boolean): UseQueryResult<ContainerListing, Error> {
  return useQuery({
    queryKey: queryKeys.containers.list,
    queryFn: () => unwrap(window.north.containers.list()),
    enabled
  })
}

/** Polls only while the page is mounted and the engine is up. */
export function useContainerStats(enabled: boolean): UseQueryResult<ContainerStats[], Error> {
  return useQuery({
    queryKey: queryKeys.containers.stats,
    queryFn: () => unwrap(window.north.containers.stats()),
    enabled,
    refetchInterval: enabled ? STATS_INTERVAL_MS : false
  })
}

function useInvalidateContainers(): () => void {
  const queryClient = useQueryClient()
  return () => {
    void queryClient.invalidateQueries({ queryKey: ['containers'] })
  }
}

function useErrorToast(): (error: Error) => void {
  const { t } = useTranslation()
  return (error) => {
    toast.error(t(`containers.error.${codeOf(error)}`))
  }
}

export function useContainerAction(): UseMutationResult<null, Error, ContainerActionInput> {
  const invalidate = useInvalidateContainers()
  const onError = useErrorToast()
  return useMutation({
    mutationFn: (input) => unwrap(window.north.containers.act(input)),
    onError,
    onSettled: invalidate
  })
}

export function useContainerMemoryLimit(): UseMutationResult<
  null,
  Error,
  ContainerMemoryLimitInput
> {
  const { t } = useTranslation()
  const invalidate = useInvalidateContainers()
  const onError = useErrorToast()
  return useMutation({
    mutationFn: (input) => unwrap(window.north.containers.setMemoryLimit(input)),
    onSuccess: () => {
      toast.success(t('containers.toast.limitSet'))
    },
    onError,
    onSettled: invalidate
  })
}

export function useRemoveStaleContainers(): UseMutationResult<
  { removed: number; failed: number },
  Error,
  void
> {
  const { t } = useTranslation()
  const invalidate = useInvalidateContainers()
  const onError = useErrorToast()
  return useMutation({
    mutationFn: () => unwrap(window.north.containers.removeStale()),
    onSuccess: (value) => {
      toast.success(t('containers.toast.staleRemoved', value))
    },
    onError,
    onSettled: invalidate
  })
}
