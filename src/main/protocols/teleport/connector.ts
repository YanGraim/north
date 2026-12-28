import { TELEPORT_AUTH_PATTERN } from '@shared/types'
import { z } from 'zod'

/**
 * Which login connector `tsh login` should use when the connection names none
 * (BUG-009). A cluster can default to local passwords, which tsh only asks for
 * in a terminal, and still offer SSO. The proxy's own login page reads the
 * same settings from `/web/config.js`: an internal endpoint, so any surprise
 * in it means "unknown" and never stops the connection.
 */

export type FetchLike = (url: string, init: RequestInit) => Promise<Response>

export type TeleportLoginSettings = { authType: string; connectors: string[] }

const ConfigSchema = z.object({
  auth: z.object({
    authType: z.string(),
    providers: z.array(z.object({ name: z.string() })).nullish()
  })
})

/** `var GRV_CONFIG = {...};` parsed as JSON, never evaluated; null when it isn't that. */
export function parseTeleportWebConfig(body: string): TeleportLoginSettings | null {
  const json = body.match(/^\s*var\s+GRV_CONFIG\s*=\s*(\{[\s\S]*\})\s*;?\s*$/)?.[1]
  if (!json) return null
  try {
    const { auth } = ConfigSchema.parse(JSON.parse(json))
    return { authType: auth.authType, connectors: (auth.providers ?? []).map((p) => p.name) }
  } catch {
    return null
  }
}

/** The connector for `--auth`, or null to keep the cluster's default. */
export function chooseConnector(settings: TeleportLoginSettings | null): string | null {
  if (settings?.authType !== 'local') return null
  const usable = settings.connectors.filter((name) => TELEPORT_AUTH_PATTERN.test(name))
  if (settings.connectors.length > 1 && usable.length > 0) {
    throw new Error(
      `Teleport: o login padrão deste bastion é por senha e há mais de um conector SSO (${usable.join(', ')}). Edite a conexão e informe um deles em "Conector de login (SSO)".`
    )
  }
  return usable[0] ?? null
}

export async function discoverConnector(
  proxy: string,
  fetchImpl: FetchLike = fetch,
  timeoutMs = 8_000
): Promise<string | null> {
  let settings: TeleportLoginSettings | null = null
  try {
    const res = await fetchImpl(`https://${proxy}/web/config.js`, {
      credentials: 'omit',
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (res.ok) settings = parseTeleportWebConfig(await res.text())
  } catch {
    // unreachable, bad TLS or timeout: tsh decides, and reports its own error
  }
  return chooseConnector(settings)
}
