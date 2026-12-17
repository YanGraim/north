/** `stable`: published releases. `beta`: also the `-beta.N` builds (homologação). */
export type UpdateChannel = 'stable' | 'beta'

export type UpdateStatus = {
  enabled: boolean
  channel: UpdateChannel
  checking: boolean
  available: boolean
  version: string | null
  downloaded: boolean
  downloading: boolean
  progress: number | null
  error: string | null
}
