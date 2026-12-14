import { z } from 'zod'
import { IdSchema } from './client'

/** A local port forward (ssh -L): 127.0.0.1:localPort → remoteHost:remotePort seen from the server. */
export const TunnelSpecSchema = z.object({
  connectionId: IdSchema,
  localPort: z.number().int().min(1024).max(65535),
  remoteHost: z
    .string()
    .trim()
    .min(1)
    .max(253)
    .regex(/^[^\s]+$/),
  remotePort: z.number().int().min(1).max(65535)
})
export type TunnelSpec = z.infer<typeof TunnelSpecSchema>

export const TunnelStateSchema = TunnelSpecSchema.extend({
  id: z.string(),
  status: z.enum(['starting', 'open', 'error']),
  connections: z.number().int().nonnegative(),
  errorCode: z.string().nullable(),
  startedAt: z.string()
})
export type TunnelState = z.infer<typeof TunnelStateSchema>
