import type { NorthApi } from '@shared/ipc'

export type {
  ContainerAction,
  ContainerEngineStatus,
  ContainerErrorCode,
  ContainerListing,
  ContainerLogMessage,
  ContainerResult,
  ContainerStats,
  ContainerSummary
} from '@shared/types'
export type NorthApiContainers = NorthApi['containers']
