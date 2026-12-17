import { z } from 'zod'

/** `X.Y.Z`: the North release a server image belongs to. */
export const ServerVersionSchema = z.string().regex(/^\d+\.\d+\.\d+$/)

export const ServerUpdateStateSchema = z.enum(['idle', 'running', 'done', 'failed'])
export type ServerUpdateState = z.infer<typeof ServerUpdateStateSchema>

/** Steps the updater goes through, in order. */
export const ServerUpdateStepSchema = z.enum(['backup', 'download', 'restart', 'check', 'rollback'])
export type ServerUpdateStep = z.infer<typeof ServerUpdateStepSchema>

export const ServerUpdateStatusSchema = z.object({
  /** Version this server runs. */
  current: z.string(),
  /** Latest North release, or null when it could not be checked. */
  latest: ServerVersionSchema.nullable(),
  /** `latest` is newer than `current`. */
  available: z.boolean(),
  /** The updater container answered in the last minutes (automatic update is set up). */
  updater: z.boolean(),
  state: ServerUpdateStateSchema,
  step: ServerUpdateStepSchema.nullable(),
  /** Version being (or last) installed. */
  target: z.string().nullable(),
  message: z.string().nullable(),
  at: z.string().nullable()
})
export type ServerUpdateStatus = z.infer<typeof ServerUpdateStatusSchema>

export const StartServerUpdateBodySchema = z.object({ version: ServerVersionSchema })

/** a > b for `X.Y.Z` (anything else compares as 0.0.0). */
export function isNewerServerVersion(a: string, b: string): boolean {
  const parse = (v: string) =>
    ServerVersionSchema.safeParse(v).success ? v.split('.').map(Number) : [0, 0, 0]
  const x = parse(a)
  const y = parse(b)
  for (let i = 0; i < 3; i++) {
    if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0)
  }
  return false
}
