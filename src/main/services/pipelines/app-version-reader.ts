import { shellQuote } from '@shared/lib/shell-quote'
import type { AppVersionReading } from '@shared/types'
import type { RemoteExecSession } from '../workflows/remote-exec-service'

/** `~/x` stays expandable by the remote shell; anything else is quoted as is. */
function cdTarget(path: string): string {
  if (path === '~') return '~'
  if (path.startsWith('~/')) return `~/${shellQuote(path.slice(2))}`
  return shellQuote(path)
}

/**
 * Read-only: which commit HEAD is on, the newest tag pointing at it and the
 * branch. `safe.directory` because deploy folders are often owned by
 * another user (git refuses them otherwise).
 */
export function appVersionCommand(path: string): string {
  const git = "git -c safe.directory='*'"
  return [
    `cd ${cdTarget(path)} 2>/dev/null || { echo 'error=folder not found'; exit 0; }`,
    `sha=$(${git} rev-parse --short HEAD 2>/dev/null) || { echo 'error=not a git checkout'; exit 0; }`,
    `tag=$(${git} tag --points-at HEAD --sort=-creatordate 2>/dev/null | head -n 1)`,
    `branch=$(${git} symbolic-ref --short -q HEAD 2>/dev/null)`,
    `printf 'sha=%s\\ntag=%s\\nbranch=%s\\n' "$sha" "$tag" "$branch"`
  ].join('\n')
}

export function parseAppVersion(stdout: string): AppVersionReading {
  const kv: Record<string, string> = {}
  for (const line of stdout.split('\n')) {
    const m = /^(sha|tag|branch|error)=(.*)$/.exec(line.trim())
    if (m?.[1]) kv[m[1]] = (m[2] ?? '').trim()
  }
  if (kv.error) return { ref: null, sha: null, branch: null, error: kv.error.slice(0, 500) }
  if (!kv.sha) return { ref: null, sha: null, branch: null, error: 'unexpected output' }
  return {
    ref: kv.tag ? kv.tag.slice(0, 200) : null,
    sha: kv.sha.slice(0, 64),
    branch: kv.branch ? kv.branch.slice(0, 200) : null,
    error: null
  }
}

export async function readAppVersion(
  session: RemoteExecSession,
  path: string
): Promise<AppVersionReading> {
  try {
    const res = await session.exec(appVersionCommand(path), { timeoutMs: 30_000 })
    return parseAppVersion(res.stdout)
  } catch (error) {
    return { ref: null, sha: null, branch: null, error: (error as Error).message.slice(0, 500) }
  }
}
