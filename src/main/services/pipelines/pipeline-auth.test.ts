import { describe, expect, it } from 'vitest'
import type { RemoteExecSession } from '../workflows/remote-exec-service'
import { pipelineAuthScript } from './pipeline-auth'

const NONE = { sudo: null, gitKey: null, gitUsername: null, gitPassword: null }
const session = (sudoNoPassword: boolean): RemoteExecSession => ({
  async exec(cmd) {
    return { exitCode: cmd === 'sudo -n true' && sudoNoPassword ? 0 : 1, stdout: '', stderr: '' }
  },
  async dispose() {}
})

describe('pipeline auth', () => {
  it('uses the sudo password and masks it', async () => {
    const out = await pipelineAuthScript(session(false), 'prod', ['sudo'], 'docker ps', {
      ...NONE,
      sudo: 's3nh4'
    })
    expect(out.script).toContain('sudo -S')
    expect(out.secrets).toEqual(['s3nh4'])
  })

  it('falls back to passwordless sudo on key-only servers', async () => {
    const out = await pipelineAuthScript(session(true), 'prod', ['sudo'], 'docker ps', NONE)
    expect(out.script).toContain('sudo -S')
    expect(out.secrets).toEqual([])
  })

  it('explains what to set when sudo needs a password or git has nothing', async () => {
    await expect(pipelineAuthScript(session(false), 'prod', ['sudo'], 'x', NONE)).rejects.toThrow(
      /Senha sudo/
    )
    await expect(
      pipelineAuthScript(session(true), 'prod', ['git'], 'git pull', NONE)
    ).rejects.toThrow(/Chave SSH do Git/)
  })

  it('prefers the Git key over user and password', async () => {
    const key = '-----BEGIN OPENSSH PRIVATE KEY-----\nk\n-----END OPENSSH PRIVATE KEY-----\n'
    const out = await pipelineAuthScript(session(true), 'prod', ['git'], 'git pull', {
      ...NONE,
      gitKey: key,
      gitUsername: 'u',
      gitPassword: 'p'
    })
    expect(out.script).toContain('NORTH_GIT_KEY')
    expect(out.script).not.toContain('ASKPASS=')
    expect(out.secrets).toEqual([key.trim()])
  })
})
