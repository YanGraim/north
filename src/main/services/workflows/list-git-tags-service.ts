import { Buffer } from 'node:buffer'
import { shellQuote } from '@shared/lib/shell-quote'
import { wrapCommandForAuth } from './auth-wrap'
import type { RemoteExecSession } from './remote-exec-service'

export type GitFetchCredentials = {
  username?: string
  password: string
}

/**
 * `git fetch --tags` then lists tags, newest first — an ad-hoc, one-shot
 * action (not part of a workflow run) that powers a `select` input's
 * `gitTagsSource` in the run-parameters dialog. Same `git -C <path> ...`
 * pattern as `git-tracking-service.ts` (each `exec()` call has no
 * persisted cwd, so `-C` is required rather than `cd &&`).
 *
 * `gitCredentials` — the connection's "Usuário Git"/"Senha Git" secrets,
 * when set — wrap the fetch with the same askpass+insteadOf mechanism
 * `ssh.exec` uses, so a private HTTPS remote (Bitbucket/GitHub/GitLab)
 * doesn't fail with "could not read Username" in this non-interactive exec.
 *
 * `sudoPassword` — the connection's "Senha sudo" secret, when set — wraps
 * every command with `sudo -S`, the same way an `ssh.exec` step with the
 * sudo hint does, for repos only readable/fetchable as another user (e.g.
 * a deploy dir owned by `www-data`). Never prompts; if the secret isn't
 * registered, commands run unprivileged like before.
 */
export async function listGitTags(
  exec: RemoteExecSession,
  repositoryPath: string,
  gitCredentials?: GitFetchCredentials,
  sudoPassword?: string,
  gitKey?: string
): Promise<string[]> {
  const path = shellQuote(repositoryPath)
  const wrapWith =
    (sudo: string | undefined) =>
    (command: string): string => {
      const hints = [
        ...(sudo !== undefined ? (['sudo'] as const) : []),
        ...(gitCredentials || gitKey ? (['git'] as const) : [])
      ]
      return hints.length > 0
        ? wrapCommandForAuth(command, [...hints], {
            sudo,
            gitUsername: gitCredentials?.username,
            gitPassword: gitCredentials?.password,
            gitKey
          })
        : command
    }

  try {
    return await fetchAndList(exec, path, wrapWith(sudoPassword))
  } catch (error) {
    const stderr = (error as GitCommandError).stderr ?? ''
    if (!(error instanceof GitCommandError) || !isPermissionError(stderr)) {
      throw toFriendlyError(stderr, gitCredentials, sudoPassword, gitKey)
    }
    // The checkout's .git belongs to another user (often root, after a `sudo git pull`).
    if (sudoPassword === undefined && (await passwordlessSudo(exec))) {
      try {
        return await fetchAndList(exec, path, wrapWith(''))
      } catch {
        // fall through to the read-only listing
      }
    }
    // Asking the remote needs no write access to .git.
    const remote = await exec.exec(
      wrapWith(undefined)(`git -C ${path} ls-remote --tags --refs origin`),
      { timeoutMs: 15_000 }
    )
    if (remote.exitCode === 0) return parseRemoteTags(remote.stdout)
    throw toFriendlyError(stderr, gitCredentials, sudoPassword, gitKey)
  }
}

class GitCommandError extends Error {
  constructor(readonly stderr: string) {
    super(stderr)
  }
}

async function fetchAndList(
  exec: RemoteExecSession,
  path: string,
  wrap: (command: string) => string
): Promise<string[]> {
  const fetchResult = await exec.exec(wrap(`git -C ${path} fetch --tags --quiet`), {
    timeoutMs: 15_000
  })
  if (fetchResult.exitCode !== 0) throw new GitCommandError(fetchResult.stderr)

  // `--sort=-creatordate` needs Git >= 2.19 — older Git on the remote (common
  // on legacy servers) rejects it with "unknown field name" or similar and
  // the tags would otherwise silently come back empty. Fall back to the
  // plain, unsorted `git tag` in that case rather than surfacing nothing.
  const sortedResult = await exec.exec(wrap(`git -C ${path} tag --sort=-creatordate`), {
    timeoutMs: 15_000
  })
  if (sortedResult.exitCode === 0) {
    return parseTagList(sortedResult.stdout)
  }
  if (!/unknown field name|unknown sort|invalid --sort/i.test(sortedResult.stderr)) {
    throw new GitCommandError(sortedResult.stderr)
  }
  const plainResult = await exec.exec(wrap(`git -C ${path} tag`), { timeoutMs: 15_000 })
  if (plainResult.exitCode !== 0) throw new GitCommandError(plainResult.stderr)
  return parseTagList(plainResult.stdout)
}

const isPermissionError = (stderr: string): boolean =>
  /permission denied|cannot lock ref|dubious ownership|insufficient permission/i.test(stderr)

async function passwordlessSudo(exec: RemoteExecSession): Promise<boolean> {
  try {
    return (await exec.exec('sudo -n true', { timeoutMs: 10_000 })).exitCode === 0
  } catch {
    return false
  }
}

/** `<sha>\trefs/tags/<name>` lines → names, highest version first. */
export function parseRemoteTags(stdout: string): string[] {
  return stdout
    .split('\n')
    .map((line) => line.trim().split(/\s+/)[1] ?? '')
    .filter((ref) => ref.startsWith('refs/tags/'))
    .map((ref) => ref.slice('refs/tags/'.length))
    .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
}

function parseTagList(stdout: string): string[] {
  return stdout
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
}

function toFriendlyError(
  stderr: string,
  gitCredentials: GitFetchCredentials | undefined,
  sudoPassword: string | undefined,
  gitKey?: string
): Error {
  const locks = stderr.match(/cannot lock ref/gi)?.length ?? 0
  const dir = /Unable to create '([^']*?\.git)\//.exec(stderr)?.[1]
  const message =
    locks > 1
      ? `Sem permissão para gravar em ${dir ?? '.git'} (${locks} refs). A pasta deve pertencer a outro usuário (root, depois de um sudo git?)`
      : redactSecrets(stderr.trim(), gitCredentials, sudoPassword, gitKey) ||
        'Não foi possível listar as tags do repositório'
  if (
    !gitCredentials &&
    !gitKey &&
    /could not read username|authentication failed|publickey/i.test(message)
  ) {
    return new Error(
      `${message} — preencha "Usuário Git" e "Senha Git", ou a "Chave SSH do Git", nas credenciais da conexão`
    )
  }
  if (sudoPassword === undefined && isPermissionError(stderr)) {
    return new Error(
      `${message} — preencha "Senha sudo" nas credenciais da conexão, ou corrija o dono da pasta (chown)`
    )
  }
  return new Error(message)
}

/** Git's stderr can echo the credentials we inject (URL userinfo, Basic header); never show them. */
function redactSecrets(
  text: string,
  gitCredentials: GitFetchCredentials | undefined,
  sudoPassword: string | undefined,
  gitKey?: string
): string {
  let out = text.replace(/(\/\/)[^/\s@]*@/g, '$1***@')
  const secrets: string[] = []
  if (gitCredentials) {
    const { username, password } = gitCredentials
    secrets.push(Buffer.from(`${username ?? ''}:${password}`, 'utf8').toString('base64'))
    secrets.push(encodeURIComponent(password), password)
  }
  if (sudoPassword) secrets.push(sudoPassword)
  if (gitKey) secrets.push(gitKey.trim())
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('***')
  }
  return out
}
