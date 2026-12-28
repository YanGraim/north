import type { ConnectOptions } from '@shared/protocols'
import type { Connection } from '@shared/types'
import type { Client, Prompt } from 'ssh2'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  attachKeyboardInteractivePassword,
  buildSshConnectConfig,
  canConnectToAgent,
  resolveLocalSshAgent,
  WINDOWS_OPENSSH_AGENT_PIPE
} from './ssh-auth'

function baseConnection(overrides: Partial<Connection> = {}): Connection {
  return {
    id: '11111111-1111-1111-1111-111111111111',
    groupId: '22222222-2222-2222-2222-222222222222',
    name: 'box',
    description: null,
    protocol: 'ssh',
    host: '127.0.0.1',
    port: 22,
    username: 'root',
    authMethod: 'password',
    credentialRef: null,
    privateKeyPath: null,
    agentForward: false,
    jumpHostId: null,
    defaultCommand: null,
    startupDirectory: null,
    teleportProxy: null,
    teleportAuth: null,
    logFiles: [],
    notes: null,
    os: null,
    icon: null,
    color: null,
    owner: null,
    links: [],
    vpnRequired: false,
    vpnMode: 'inherit',
    vpnProfileId: null,
    checklist: [],
    relatedFiles: [],
    isFavorite: false,
    accessCount: 0,
    totalConnectedMs: 0,
    lastConnectedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  }
}

function baseOpts(overrides: Partial<ConnectOptions> = {}): ConnectOptions {
  return {
    connection: baseConnection(),
    sessionId: '33333333-3333-3333-3333-333333333333',
    resolveSecret: vi.fn(),
    verifyHostKey: vi.fn(async () => true),
    ...overrides
  }
}

describe('buildSshConnectConfig', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('throws a clear error when password auth has no credentialRef', async () => {
    await expect(buildSshConnectConfig(baseOpts())).rejects.toThrow(
      /Senha não configurada para esta conexão/
    )
  })

  it('propagates friendly decrypt errors from resolveSecret', async () => {
    const message =
      'Não foi possível ler a senha salva. Edite a conexão e defina a senha novamente.'
    const resolveSecret = vi.fn().mockRejectedValue(new Error(message))

    await expect(
      buildSshConnectConfig(
        baseOpts({
          connection: baseConnection({ credentialRef: '44444444-4444-4444-4444-444444444444' }),
          resolveSecret
        })
      )
    ).rejects.toThrow(message)

    expect(resolveSecret).toHaveBeenCalledWith('44444444-4444-4444-4444-444444444444')
  })

  it('sets password when resolveSecret succeeds', async () => {
    const resolveSecret = vi.fn().mockResolvedValue('s3cret')
    const config = await buildSshConnectConfig(
      baseOpts({
        connection: baseConnection({ credentialRef: '44444444-4444-4444-4444-444444444444' }),
        resolveSecret
      })
    )
    expect(config.password).toBe('s3cret')
    expect(config.tryKeyboard).toBe(true)
    expect(config.host).toBe('127.0.0.1')
    expect(config.port).toBe(22)
  })

  it('answers keyboard-interactive prompts with the password', () => {
    const handlers = new Map<string, (...args: unknown[]) => void>()
    const client = {
      on(event: string, handler: (...args: unknown[]) => void) {
        handlers.set(event, handler)
        return client
      }
    } as unknown as Client

    attachKeyboardInteractivePassword(client, 's3cret')
    const finish = vi.fn()
    const prompts = [{ prompt: 'Password: ', echo: false }] as Prompt[]
    handlers.get('keyboard-interactive')?.('', '', '', prompts, finish)
    expect(finish).toHaveBeenCalledWith(['s3cret'])
  })
})

describe('resolveLocalSshAgent', () => {
  it('prefers SSH_AUTH_SOCK on any platform', async () => {
    await expect(
      resolveLocalSshAgent({ SSH_AUTH_SOCK: '/tmp/agent.sock' }, 'win32', async () => true)
    ).resolves.toBe('/tmp/agent.sock')
  })

  it("falls back to Windows' OpenSSH agent pipe when it exists", async () => {
    await expect(resolveLocalSshAgent({}, 'win32', async () => true)).resolves.toBe(
      WINDOWS_OPENSSH_AGENT_PIPE
    )
    await expect(resolveLocalSshAgent({}, 'win32', async () => false)).resolves.toBeNull()
  })

  it('returns null on mac/linux without SSH_AUTH_SOCK', async () => {
    await expect(resolveLocalSshAgent({}, 'darwin', async () => true)).resolves.toBeNull()
  })
})

describe('canConnectToAgent', () => {
  it('is true for a listening socket and false for a missing one', async () => {
    const { createServer } = await import('node:net')
    const { mkdtempSync } = await import('node:fs')
    const { tmpdir } = await import('node:os')
    const { join } = await import('node:path')
    const sock = join(mkdtempSync(join(tmpdir(), 'agent-')), 'a.sock')
    const server = createServer((c) => c.end())
    await new Promise<void>((r) => server.listen(sock, r))
    await expect(canConnectToAgent(sock)).resolves.toBe(true)
    await new Promise<void>((r) => server.close(() => r()))
    await expect(canConnectToAgent(sock)).resolves.toBe(false)
  })
})

describe('buildSshConnectConfig agent forwarding', () => {
  it('points at the local agent when forwarding is on, even with key auth', async () => {
    vi.stubEnv('SSH_AUTH_SOCK', '/tmp/agent.sock')
    const config = await buildSshConnectConfig(
      baseOpts({ connection: baseConnection({ authMethod: 'none', agentForward: true }) })
    )
    expect(config.agent).toBe('/tmp/agent.sock')
    vi.unstubAllEnvs()
  })

  it('still connects without an agent, like ssh -A', async () => {
    vi.stubEnv('SSH_AUTH_SOCK', '')
    const config = await buildSshConnectConfig(
      baseOpts({ connection: baseConnection({ authMethod: 'none', agentForward: true }) })
    )
    expect(config.agent).toBeUndefined()
    vi.unstubAllEnvs()
  })

  it('leaves the agent alone when forwarding is off', async () => {
    vi.stubEnv('SSH_AUTH_SOCK', '/tmp/agent.sock')
    const config = await buildSshConnectConfig(
      baseOpts({ connection: baseConnection({ authMethod: 'none' }) })
    )
    expect(config.agent).toBeUndefined()
    vi.unstubAllEnvs()
  })
})
