import { queryKeys } from '@renderer/lib/query-keys'
import type {
  ApprovePipelineRunInput,
  Pipeline,
  PipelineRun,
  PipelineRunDetail,
  PipelineRunStep,
  RunPipelineInput,
  SavePipelineInput,
  SetPipelineSecretInput
} from '@shared/types'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

export function usePipelines() {
  return useQuery({
    queryKey: queryKeys.pipelines.list,
    queryFn: () => window.north.pipelines.list()
  })
}

export function useLastPipelineRuns() {
  return useQuery({
    queryKey: queryKeys.pipelines.lastRuns,
    queryFn: () => window.north.pipelines.lastRuns()
  })
}

export function usePipelineConnections() {
  return useQuery({
    queryKey: queryKeys.pipelines.connections,
    queryFn: () => window.north.pipelines.connections(),
    staleTime: 30_000
  })
}

export function usePipelineRuns(pipelineId: string | null) {
  return useQuery({
    queryKey: queryKeys.pipelines.runs(pipelineId ?? ''),
    queryFn: () => window.north.pipelines.runs(pipelineId ?? ''),
    enabled: Boolean(pipelineId),
    refetchInterval: (q) => (q.state.data?.some((r) => r.status === 'running') ? 5000 : false)
  })
}

export function usePipelineRunDetail(runId: string | null) {
  return useQuery({
    queryKey: queryKeys.pipelines.run(runId ?? ''),
    queryFn: () => window.north.pipelines.runDetail(runId ?? ''),
    enabled: Boolean(runId),
    // A run another person (or a schedule elsewhere) is executing only reaches here by reading again.
    refetchInterval: (q) => (q.state.data?.status === 'running' ? 3000 : false)
  })
}

export function useSavePipeline() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: SavePipelineInput) => window.north.pipelines.save(input),
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.pipelines.list })
  })
}

export function useDeletePipeline() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => window.north.pipelines.delete(id),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['pipelines'] })
  })
}

export function useSetPipelineSecret() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: SetPipelineSecretInput) => window.north.pipelines.setSecret(input),
    onSuccess: (p: Pipeline) =>
      qc.setQueryData<Pipeline[]>(queryKeys.pipelines.list, (old) =>
        old?.map((x) => (x.id === p.id ? p : x))
      )
  })
}

export function useRunPipeline() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (input: RunPipelineInput) => window.north.pipelines.run(input),
    onSuccess: (run) =>
      void qc.invalidateQueries({ queryKey: queryKeys.pipelines.runs(run.pipelineId) })
  })
}

export function useApprovePipelineRun() {
  return useMutation({
    mutationFn: (input: ApprovePipelineRunInput) => window.north.pipelines.approve(input)
  })
}

export function useCancelPipelineRun() {
  return useMutation({ mutationFn: (runId: string) => window.north.pipelines.cancel(runId) })
}

function patchRun(list: PipelineRun[] | undefined, run: PipelineRun): PipelineRun[] {
  const rest = (list ?? []).filter((r) => r.id !== run.id)
  return [run, ...rest].sort((a, b) => b.startedAt.localeCompare(a.startedAt))
}

/** Keeps runs, last runs and open run details in sync with live events. */
export function usePipelineRunEvents(): void {
  const qc = useQueryClient()
  useEffect(
    () =>
      window.north.pipelines.onRunEvent(({ runId, pipelineId, event }) => {
        if (event.type === 'run') {
          qc.setQueryData<PipelineRun[]>(queryKeys.pipelines.runs(pipelineId), (old) =>
            patchRun(old, event.run)
          )
          qc.setQueryData<PipelineRun[]>(queryKeys.pipelines.lastRuns, (old) => [
            event.run,
            ...(old ?? []).filter((r) => r.pipelineId !== pipelineId)
          ])
          qc.setQueryData<PipelineRunDetail | null>(queryKeys.pipelines.run(runId), (old) =>
            old ? { ...old, ...event.run } : old
          )
          return
        }
        qc.setQueryData<PipelineRunDetail | null>(queryKeys.pipelines.run(runId), (old) => {
          if (!old) return old
          const steps: PipelineRunStep[] = old.steps.map((s) => {
            if (event.type === 'step' && s.key === event.step.key) return { ...s, ...event.step }
            if (event.type === 'log' && s.key === event.key)
              return { ...s, log: s.log + event.chunk }
            return s
          })
          return { ...old, steps }
        })
      }),
    [qc]
  )
}
