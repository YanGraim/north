import type { ChildProcess } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import type { ConnectOptions } from '@shared/protocols'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildSshConnectConfig,
  setTeleportProvider,
  TELEPORT_AGENT_DENIED_NOTICE,
  teleportSession
} from '../ssh-auth'
import * as teleportSsh from './teleport-ssh'
import { type TeleportProfile, Tsh } from './tsh'

const URL = 'http://127.0.0.1:51234/abc-secret'
const PASSWORD_ERROR =
  'ERROR: cannot perform password login without a terminal\n\tunderlying reader is not a terminal\n'

/** A Tsh whose process prints `output` and exits with `code`. */
function fakeTsh(output = '', code = 0) {
  const tsh = new Tsh('tsh', '/tmp/home', 'bastion.example.com:443', {})
  const spawn = vi.spyOn(tsh, 'spawn').mockImplementation(() => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      stderr: new PassThrough(),
      kill: vi.fn()
    })
    setImmediate(() => {
      child.stderr.emit('data', Buffer.from(output))
      child.emit('close', code)
    })
    return child as unknown as ChildProcess
  })
  return { tsh, spawn }
}

const profile = (extensions: string[] = []): TeleportProfile => ({
  user: 'ana',
  cluster: 'c',
  logins: ['deploy'],
  validUntil: new Date(Date.now() + 3_600_000).toISOString(),
  extensions
})

afterEach(() => {
  setTeleportProvider(null)
  vi.restoreAllMocks()
})

describe('tsh login', () => {
  it('passes the connector as one argument, only when there is one', async () => {
    const { tsh, spawn } = fakeTsh()
    await tsh.login('entra', vi.fn())
    await tsh.login(null, vi.fn())
    const base = ['login', '--proxy=bastion.example.com:443', '--browser=none']
    expect(spawn.mock.calls.map(([args]) => args)).toEqual([[...base, '--auth=entra'], base])
  })

  it('refuses an invalid connector before running tsh', async () => {
    const { tsh, spawn } = fakeTsh()
    await expect(tsh.login('entra; calc', vi.fn())).rejects.toThrow(/conector.*inválido/)
    expect(spawn).not.toHaveBeenCalled()
  })

  it('explains the password error and points to the connector field', async () => {
    const { tsh } = fakeTsh(PASSWORD_ERROR, 1)
    const error = await tsh.login(null, vi.fn()).catch((e: Error) => e)
    expect((error as Error).message).toMatch(/senha.*Conector de login \(SSO\)/)
    expect((error as Error).message).not.toMatch(/terminal/i)
  })

  it('gives the login URL to the browser only, never to logs or errors', async () => {
    const logs = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) =>
      vi.spyOn(console, m).mockImplementation(() => undefined)
    )
    const { tsh } = fakeTsh(`Use the following URL to authenticate:\n ${URL}\nERROR: denied\n`, 1)
    const openUrl = vi.fn()
    const error = await tsh.login('entra', openUrl).catch((e: Error) => e)
    expect(openUrl).toHaveBeenCalledExactlyOnceWith(URL)
    expect((error as Error).message).toContain('denied')
    expect((error as Error).message).not.toContain('abc-secret')
    for (const log of logs) expect(log).not.toHaveBeenCalled()
  })
})

describe('Teleport session', () => {
  function setup(current: TeleportProfile | null, tsh = fakeTsh().tsh) {
    const body = 'var GRV_CONFIG = {"auth":{"authType":"local","providers":[{"name":"entra"}]}};'
    const fetchImpl = vi.fn(async () => new Response(body))
    vi.spyOn(Tsh, 'open').mockResolvedValue(tsh)
    vi.spyOn(tsh, 'status').mockResolvedValue(current)
    const login = vi.spyOn(tsh, 'login').mockResolvedValue()
    setTeleportProvider({ dataDir: '/tmp', openLoginUrl: vi.fn(), fetch: fetchImpl })
    return { tsh, login, fetchImpl }
  }

  it('finds the connector when the connection has none', async () => {
    const { login } = setup(null)
    await teleportSession('bastion.example.com')
    expect(login).toHaveBeenCalledExactlyOnceWith('entra', expect.any(Function))
  })

  it('prefers the connector of the connection, without asking the bastion', async () => {
    const { login, fetchImpl } = setup(null)
    await teleportSession('bastion.example.com', 'okta')
    expect(login).toHaveBeenCalledExactlyOnceWith('okta', expect.any(Function))
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reuses a valid login', async () => {
    const { login, fetchImpl } = setup(profile())
    await teleportSession('bastion.example.com')
    expect(login).not.toHaveBeenCalled()
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it.each([
    { extensions: ['permit-pty'], agentForward: true, notice: TELEPORT_AGENT_DENIED_NOTICE },
    { extensions: ['permit-pty'], agentForward: false, notice: undefined },
    { extensions: ['permit-agent-forwarding'], agentForward: true, notice: undefined }
  ])('agent notice: $extensions, asked=$agentForward', async (c) => {
    const { tsh } = setup(profile(c.extensions))
    vi.spyOn(tsh, 'material').mockResolvedValue({ privateKey: '', certificate: '', knownHosts: '' })
    vi.spyOn(teleportSsh, 'teleportConnectConfig').mockReturnValue({ username: 'deploy' })
    const config = await buildSshConnectConfig({
      connection: {
        authMethod: 'teleport',
        teleportProxy: 'bastion.example.com',
        teleportAuth: null,
        username: 'deploy',
        host: 'srv',
        agentForward: c.agentForward
      }
    } as unknown as ConnectOptions)
    expect(config.agentNotice).toBe(c.notice)
  })
})
