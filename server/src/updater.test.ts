import { execFile } from 'node:child_process'
import { chmod, mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { describe, expect, it } from 'vitest'

const run = promisify(execFile)
const SCRIPT = join(__dirname, '../updater/updater.sh')

/** A fake `docker` that logs its calls; the API is unhealthy on BAD_VERSION. */
const FAKE_DOCKER = `#!/usr/bin/env bash
echo "$*" >> "$FAKE_LOG"
case "$1 $2" in
  "exec north-db") [[ "$*" == *pg_dump* ]] && echo dump ;;
  "exec -i") cat >/dev/null ;;
  "pull "*) [ -n "$PULL_FAIL" ] && exit 1; exit 0 ;;
  "inspect "*)
    v=$(grep '^NORTH_VERSION=' "$NORTH_PROJECT_DIR/.env" | cut -d= -f2)
    [ "$v" = "$BAD_VERSION" ] && echo unhealthy || echo healthy ;;
esac
exit 0
`

async function updater(version: string, env: Record<string, string> = {}) {
  const root = await mkdtemp(join(tmpdir(), 'north-updater-'))
  const bin = join(root, 'bin')
  const dirs = {
    updates: join(root, 'updates'),
    project: join(root, 'project'),
    backups: join(root, 'backups')
  }
  await mkdir(bin)
  await mkdir(dirs.updates)
  await mkdir(dirs.project)
  await writeFile(join(bin, 'docker'), FAKE_DOCKER)
  await chmod(join(bin, 'docker'), 0o755)
  await writeFile(join(dirs.project, '.env'), 'POSTGRES_PASSWORD=x\nNORTH_VERSION=latest\n')
  await writeFile(join(dirs.updates, 'request.json'), JSON.stringify({ version }))
  const log = join(root, 'docker.log')
  await writeFile(log, '')
  await run('bash', [SCRIPT], {
    env: {
      ...process.env,
      PATH: `${bin}:${process.env.PATH}`,
      FAKE_LOG: log,
      NORTH_UPDATES_DIR: dirs.updates,
      NORTH_PROJECT_DIR: dirs.project,
      NORTH_BACKUPS_DIR: dirs.backups,
      NORTH_UPDATER_ONCE: '1',
      NORTH_HEALTH_TRIES: '2',
      NORTH_HEALTH_WAIT: '0',
      NORTH_PULL_TRIES: '2',
      NORTH_PULL_WAIT: '0',
      ...env
    }
  })
  return {
    status: JSON.parse(await readFile(join(dirs.updates, 'status.json'), 'utf8')),
    env: await readFile(join(dirs.project, '.env'), 'utf8'),
    calls: await readFile(log, 'utf8'),
    backups: await readdir(dirs.backups).catch(() => [] as string[])
  }
}

describe('north-updater', () => {
  it('backs up, pulls the fixed image and switches the API to it', async () => {
    const r = await updater('0.1.66')
    expect(r.status).toMatchObject({ state: 'done', target: '0.1.66' })
    expect(r.backups).toHaveLength(1)
    expect(r.calls).toContain('pull -q ghcr.io/yangraim/north-server:0.1.66')
    expect(r.env).toContain('NORTH_IMAGE=ghcr.io/yangraim/north-server')
    expect(r.env).toContain('NORTH_VERSION=0.1.66')
    expect(r.env).toContain('POSTGRES_PASSWORD=x')
  })

  it('rolls back image and database when the new API is not healthy', async () => {
    const r = await updater('0.1.66', { BAD_VERSION: '0.1.66' })
    expect(r.status.state).toBe('failed')
    expect(r.status.message).toContain('voltou para latest')
    expect(r.env).toContain('NORTH_VERSION=latest')
    expect(r.calls).toContain('DROP DATABASE north')
  })

  it('changes nothing when the download fails', async () => {
    const r = await updater('0.1.66', { PULL_FAIL: '1' })
    expect(r.status.state).toBe('failed')
    expect(r.env).toContain('NORTH_VERSION=latest')
    expect(r.calls).not.toContain('compose')
  })

  it('ignores a request that is not a plain version', async () => {
    const r = await updater('1.0.0; rm -rf /')
    expect(r.status.state).toBe('idle')
    expect(r.calls).toBe('')
  })
})
