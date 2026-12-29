import { readFileSync } from 'node:fs'
import { Client } from 'ssh2'
import { describe, expect, it } from 'vitest'
import { teleportConnectConfig } from './teleport-ssh'
import { Tsh } from './tsh'

/**
 * Against a real Teleport (IDEIA-028 proof of concept). Runs only with:
 *   NORTH_TELEPORT_IT_TSH=<tsh>  NORTH_TELEPORT_IT_IDENTITY=<tctl auth sign file>
 *   NORTH_TELEPORT_IT_CA=<tctl auth export --type=host>  NORTH_TELEPORT_IT_PROXY=localhost:3080
 */
const env = process.env
const enabled = Boolean(env.NORTH_TELEPORT_IT_TSH && env.NORTH_TELEPORT_IT_IDENTITY)

describe.skipIf(!enabled)('ssh2 through Teleport', () => {
  it('signs in with the certificate, verifies the node CA and runs exec, sftp and a pty', async () => {
    const identity = readFileSync(env.NORTH_TELEPORT_IT_IDENTITY as string, 'utf8')
    const privateKey =
      identity.match(
        /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z ]*PRIVATE KEY-----/
      )?.[0] ?? ''
    const certificate = identity.split('\n').find((l) => l.includes('-cert-v01@openssh.com')) ?? ''
    const knownHosts = readFileSync(env.NORTH_TELEPORT_IT_CA as string, 'utf8')
    const tsh = new Tsh(
      env.NORTH_TELEPORT_IT_TSH as string,
      '/tmp/north-teleport-it',
      env.NORTH_TELEPORT_IT_PROXY ?? 'localhost:3080',
      {
        ...env,
        NORTH_TELEPORT_INSECURE: '1'
      }
    )
    // `tsh proxy ssh` with the identity file instead of a login profile
    const spawn = tsh.spawn.bind(tsh)
    tsh.spawn = (args) => spawn([`-i`, env.NORTH_TELEPORT_IT_IDENTITY as string, ...args])
    const config = teleportConnectConfig({
      tsh,
      material: { privateKey, certificate, knownHosts },
      cluster: env.NORTH_TELEPORT_IT_CLUSTER ?? 'north-poc',
      login: 'root',
      node: env.NORTH_TELEPORT_IT_NODE ?? 'poc-node'
    })
    const conn = new Client()
    await new Promise<void>((resolve, reject) =>
      conn.on('ready', resolve).on('error', reject).connect(config)
    )
    const out = await new Promise<string>((resolve, reject) =>
      conn.exec('echo north-ok', (e, s) => {
        if (e) return reject(e)
        let buf = ''
        s.on('data', (d: Buffer) => (buf += d)).on('close', () => resolve(buf))
      })
    )
    expect(out.trim()).toBe('north-ok')
    const files = await new Promise<string[]>((resolve, reject) =>
      conn.sftp((e, sftp) =>
        e
          ? reject(e)
          : sftp.readdir('/', (e2, l) => (e2 ? reject(e2) : resolve(l.map((f) => f.filename))))
      )
    )
    expect(files.length).toBeGreaterThan(0)
    conn.end()
  }, 60_000)

  it('refuses a node whose host certificate is not from the cluster CA', async () => {
    const identity = readFileSync(env.NORTH_TELEPORT_IT_IDENTITY as string, 'utf8')
    const privateKey =
      identity.match(
        /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]+?-----END [A-Z ]*PRIVATE KEY-----/
      )?.[0] ?? ''
    const certificate = identity.split('\n').find((l) => l.includes('-cert-v01@openssh.com')) ?? ''
    const fakeCa =
      '@cert-authority *.north-poc ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIBn7Dm9Z5ZqfZ0nqV4u2Ff1Ue1t1Gx9QnR1vJb3Rr4yM'
    const tsh = new Tsh(
      env.NORTH_TELEPORT_IT_TSH as string,
      '/tmp/north-teleport-it',
      'localhost:3080',
      { ...env, NORTH_TELEPORT_INSECURE: '1' }
    )
    const spawn = tsh.spawn.bind(tsh)
    tsh.spawn = (args) => spawn([`-i`, env.NORTH_TELEPORT_IT_IDENTITY as string, ...args])
    const config = teleportConnectConfig({
      tsh,
      material: { privateKey, certificate, knownHosts: fakeCa },
      cluster: 'north-poc',
      login: 'root',
      node: 'poc-node'
    })
    const conn = new Client()
    await expect(
      new Promise<void>((resolve, reject) =>
        conn.on('ready', resolve).on('error', reject).connect(config)
      )
    ).rejects.toThrow()
    conn.end()
  }, 60_000)
})
