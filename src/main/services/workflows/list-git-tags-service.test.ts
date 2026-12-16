import { describe, expect, it, vi } from 'vitest'
import { listGitTags } from './list-git-tags-service'
import type { RemoteExecSession } from './remote-exec-service'

function fakeExec(result: { exitCode: number; stdout: string; stderr?: string }): {
  exec: RemoteExecSession
  calls: string[]
} {
  const calls: string[] = []
  return {
    exec: {
      exec: vi.fn(async (command: string) => {
        calls.push(command)
        return { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr ?? '' }
      }),
      dispose: vi.fn(async () => undefined)
    },
    calls
  }
}

/** Sequences distinct results per call, in order (fetch, then `git tag …`). */
function fakeExecSequence(results: Array<{ exitCode: number; stdout: string; stderr?: string }>): {
  exec: RemoteExecSession
  calls: string[]
} {
  const calls: string[] = []
  let i = 0
  return {
    exec: {
      exec: vi.fn(async (command: string) => {
        calls.push(command)
        const result = results[Math.min(i, results.length - 1)]
        i++
        return { exitCode: result.exitCode, stdout: result.stdout, stderr: result.stderr ?? '' }
      }),
      dispose: vi.fn(async () => undefined)
    },
    calls
  }
}

describe('listGitTags', () => {
  it('fetches tags and lists them, newest first, one per line', async () => {
    const { exec, calls } = fakeExec({
      exitCode: 0,
      stdout: 'prod-ecofitus-4.9.002\nprod-ecofitus-4.9.001\nprod-ecofitus-4.8.000\n'
    })

    const tags = await listGitTags(exec, '/var/www/html/wms-app')

    expect(tags).toEqual([
      'prod-ecofitus-4.9.002',
      'prod-ecofitus-4.9.001',
      'prod-ecofitus-4.8.000'
    ])
    expect(calls[0]).toBe("git -C '/var/www/html/wms-app' fetch --tags --quiet")
    expect(calls[1]).toBe("git -C '/var/www/html/wms-app' tag --sort=-creatordate")
  })

  it('falls back to plain `git tag` when the remote Git is too old for --sort', async () => {
    const { exec, calls } = fakeExecSequence([
      { exitCode: 0, stdout: '' }, // fetch --tags
      { exitCode: 129, stdout: '', stderr: "error: unknown field name: 'creatordate'" }, // sorted tag list
      { exitCode: 0, stdout: 'v2\nv1\n' } // plain tag list
    ])

    const tags = await listGitTags(exec, '/repo')

    expect(tags).toEqual(['v2', 'v1'])
    expect(calls).toEqual([
      "git -C '/repo' fetch --tags --quiet",
      "git -C '/repo' tag --sort=-creatordate",
      "git -C '/repo' tag"
    ])
  })

  it('returns an empty array when the repo has no tags', async () => {
    const { exec } = fakeExec({ exitCode: 0, stdout: '\n' })
    expect(await listGitTags(exec, '/repo')).toEqual([])
  })

  it('throws with the stderr message when the exec fails', async () => {
    const { exec } = fakeExec({
      exitCode: 128,
      stdout: '',
      stderr: 'fatal: not a git repository'
    })
    await expect(listGitTags(exec, '/not-a-repo')).rejects.toThrow('fatal: not a git repository')
  })

  it('shell-quotes the repository path', async () => {
    const { exec, calls } = fakeExec({ exitCode: 0, stdout: 'v1\n' })
    await listGitTags(exec, "/tmp/it's a repo")
    expect(calls[0]).toContain(String.raw`'/tmp/it'\''s a repo'`)
  })

  it('wraps the fetch with askpass credentials when given git credentials', async () => {
    const { exec, calls } = fakeExec({ exitCode: 0, stdout: 'v1\n' })
    await listGitTags(exec, '/repo', { username: 'deploy-bot', password: 's3cret' })
    expect(calls[0]).toContain('GIT_ASKPASS=')
    expect(calls[0]).toContain('GIT_TERMINAL_PROMPT=0')
    expect(calls[0]).toContain("-C '/repo' fetch --tags --quiet")
    expect(calls[0]).toContain('insteadOf')
  })

  it('does not wrap the command when no git credentials are given', async () => {
    const { exec, calls } = fakeExec({ exitCode: 0, stdout: 'v1\n' })
    await listGitTags(exec, '/repo')
    expect(calls[0]).not.toContain('GIT_ASKPASS')
  })

  it('hints at Secrets when an HTTPS remote asks for auth and no credentials were given', async () => {
    const { exec } = fakeExec({
      exitCode: 128,
      stdout: '',
      stderr:
        "fatal: could not read Username for 'https://bitbucket.org': No such device or address"
    })
    await expect(listGitTags(exec, '/repo')).rejects.toThrow(/Usuário Git.*Senha Git/)
  })

  it('does not add the Secrets hint when credentials were already provided and still failed', async () => {
    const { exec } = fakeExec({
      exitCode: 128,
      stdout: '',
      stderr: 'fatal: Authentication failed'
    })
    await expect(
      listGitTags(exec, '/repo', { username: 'deploy-bot', password: 'wrong' })
    ).rejects.toThrow('fatal: Authentication failed')
  })

  it('wraps every command with sudo when given a sudo password', async () => {
    const { exec, calls } = fakeExec({ exitCode: 0, stdout: 'v1\n' })
    await listGitTags(exec, '/repo', undefined, 's3cret')
    expect(calls[0]).toContain('sudo -S')
    expect(calls[1]).toContain('sudo -S')
  })

  it('hints at the sudo Secret when fetch fails with permission denied and no sudo password was given', async () => {
    const { exec } = fakeExec({
      exitCode: 128,
      stdout: '',
      stderr: 'fatal: unable to read current working directory: Permission denied'
    })
    await expect(listGitTags(exec, '/repo')).rejects.toThrow(/Senha sudo/)
  })

  it('redacts the git password, user:password@ and the Basic token from the error message', async () => {
    const password = 'p@ss/w:rd'
    const basic = Buffer.from(`alice:${password}`, 'utf8').toString('base64')
    const { exec } = fakeExec({
      exitCode: 128,
      stdout: '',
      stderr: [
        `fatal: unable to access 'https://alice:${encodeURIComponent(password)}@bitbucket.org/x/y.git/': 403`,
        `raw ${password} header Authorization: Basic ${basic}`
      ].join('\n')
    })
    const error = await listGitTags(exec, '/repo', { username: 'alice', password }).catch(
      (e: Error) => e
    )
    expect(error).toBeInstanceOf(Error)
    const message = (error as Error).message
    expect(message).toContain('fatal: unable to access')
    expect(message).not.toContain(password)
    expect(message).not.toContain(encodeURIComponent(password))
    expect(message).not.toContain(basic)
    expect(message).not.toContain('alice:')
  })

  it('redacts the sudo password from the error message', async () => {
    const { exec } = fakeExec({
      exitCode: 1,
      stdout: '',
      stderr: 'sudo: 3 incorrect password attempts (tried hunter2-sudo)'
    })
    const error = await listGitTags(exec, '/repo', undefined, 'hunter2-sudo').catch((e: Error) => e)
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('incorrect password attempts')
    expect((error as Error).message).not.toContain('hunter2-sudo')
  })
})

describe('listGitTags when .git belongs to another user', () => {
  const LOCK = [
    "error: cannot lock ref 'refs/remotes/origin/a': Unable to create '/srv/app/.git/refs/remotes/origin/a.lock': Permission denied",
    "error: cannot lock ref 'refs/remotes/origin/b': Unable to create '/srv/app/.git/refs/remotes/origin/b.lock': Permission denied"
  ].join('\n')

  it('retries with passwordless sudo', async () => {
    const { exec, calls } = fakeExecSequence([
      { exitCode: 1, stdout: '', stderr: LOCK }, // fetch
      { exitCode: 0, stdout: '' }, // sudo -n true
      { exitCode: 0, stdout: '' }, // fetch with sudo
      { exitCode: 0, stdout: 'v2\nv1\n' } // tag list
    ])
    expect(await listGitTags(exec, '/srv/app')).toEqual(['v2', 'v1'])
    expect(calls[1]).toBe('sudo -n true')
    expect(calls[2]).toContain('sudo -S')
  })

  it('falls back to ls-remote, which writes nothing', async () => {
    const { exec, calls } = fakeExecSequence([
      { exitCode: 1, stdout: '', stderr: LOCK }, // fetch
      { exitCode: 1, stdout: '', stderr: 'sudo: a password is required' }, // sudo -n true
      {
        exitCode: 0,
        stdout:
          'aaa\trefs/tags/prod-acme-4.12.009\nbbb\trefs/tags/prod-acme-4.12.010\nccc\trefs/tags/prod-acme-4.9.001\n'
      }
    ])
    expect(await listGitTags(exec, '/srv/app')).toEqual([
      'prod-acme-4.12.010',
      'prod-acme-4.12.009',
      'prod-acme-4.9.001'
    ])
    expect(calls[2]).toBe("git -C '/srv/app' ls-remote --tags --refs origin")
  })

  it('summarizes the lock errors instead of one line per branch', async () => {
    const { exec } = fakeExec({ exitCode: 1, stdout: '', stderr: LOCK })
    const error = await listGitTags(exec, '/srv/app').catch((e: Error) => e)
    expect((error as Error).message).toContain(
      'Sem permissão para gravar em /srv/app/.git (2 refs)'
    )
    expect((error as Error).message).not.toContain('cannot lock ref')
  })
})
