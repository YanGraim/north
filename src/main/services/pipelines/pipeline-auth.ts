import { type AuthCredentials, wrapCommandForAuth } from '../workflows/auth-wrap'
import type { RemoteExecSession } from '../workflows/remote-exec-service'

export type ConnectionCredentials = {
  sudo: string | null
  gitKey: string | null
  gitUsername: string | null
  gitPassword: string | null
}

/**
 * A pipeline step with `auth: [sudo, git]` runs like a workflow step with
 * the same hints: the connection's own credentials (same vault), never
 * written in the YAML or the log.
 */
export async function pipelineAuthScript(
  session: RemoteExecSession,
  target: string,
  hints: Array<'sudo' | 'git'>,
  script: string,
  found: ConnectionCredentials
): Promise<{ script: string; secrets: string[] }> {
  const creds: AuthCredentials = {}
  if (hints.includes('sudo')) {
    if (found.sudo != null) creds.sudo = found.sudo
    else if ((await session.exec('sudo -n true', { timeoutMs: 10_000 })).exitCode === 0) {
      // Key-only servers usually have passwordless sudo.
      creds.sudo = ''
    } else {
      throw new Error(
        `auth: sudo pede senha em "${target}": cadastre a "Senha sudo" nas credenciais da conexão`
      )
    }
  }
  if (hints.includes('git')) {
    if (found.gitKey) creds.gitKey = found.gitKey
    else if (found.gitPassword) {
      creds.gitUsername = found.gitUsername ?? ''
      creds.gitPassword = found.gitPassword
    } else {
      throw new Error(
        `auth: git sem credencial em "${target}": envie a "Chave SSH do Git" ou cadastre usuário e senha nas credenciais da conexão`
      )
    }
  }
  const secrets = [creds.sudo, creds.gitKey?.trim(), creds.gitPassword].filter((v): v is string =>
    Boolean(v)
  )
  return { script: wrapCommandForAuth(script, hints, creds), secrets }
}
