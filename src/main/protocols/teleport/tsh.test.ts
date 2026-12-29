import { generateKeyPairSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { hostCertificateAuthorities, toSsh2PrivateKey } from './teleport-ssh'
import {
  cleanTshError,
  isProfileValid,
  normalizeProxy,
  parseTshNodes,
  parseTshStatus,
  teleportHome,
  tshCandidates
} from './tsh'

describe('tsh helpers', () => {
  it('normalizes the proxy address and keeps a folder per proxy', () => {
    expect(normalizeProxy('https://bastion.gmofacilities.com.br/')).toBe(
      'bastion.gmofacilities.com.br:443'
    )
    expect(normalizeProxy('localhost:3080')).toBe('localhost:3080')
    expect(() => normalizeProxy('bad host; rm -rf /')).toThrow()
    expect(teleportHome('/data', 'bastion.example.com:443')).toMatch(
      /teleport[\\/]bastion\.example\.com_443$/
    )
  })

  it('reads tsh status and nodes', () => {
    const profile = parseTshStatus(
      JSON.stringify({
        active: {
          username: 'juan.nunes@gruppe.com.br',
          cluster: 'bastion.gmofacilities.com.br',
          logins: ['bnexus', 'bnexus-adm'],
          valid_until: '2026-12-17T17:00:36-03:00',
          extensions: ['login-ip', 'permit-pty']
        }
      })
    )
    expect(profile).toMatchObject({
      user: 'juan.nunes@gruppe.com.br',
      logins: ['bnexus', 'bnexus-adm']
    })
    expect(isProfileValid(profile, Date.parse('2026-12-17T19:00:00Z'))).toBe(true)
    expect(isProfileValid(profile, Date.parse('2026-12-17T19:58:00Z'))).toBe(false)
    expect(parseTshStatus('{}')).toBeNull()
    expect(
      parseTshNodes(
        JSON.stringify([
          { metadata: { name: 'uuid-2', labels: {} }, spec: { hostname: 'srv-b' } },
          { metadata: { name: 'uuid-1', labels: { env: 'hml' } }, spec: { hostname: 'srv-a' } }
        ])
      ).map((n) => n.hostname)
    ).toEqual(['srv-a', 'srv-b'])
  })

  it('cleans tsh errors and never keeps the login callback URL', () => {
    expect(cleanTshError('\u001b[31mERROR:\u001b[0m access denied to bnexus\n')).toBe(
      'access denied to bnexus'
    )
    expect(cleanTshError('open http://127.0.0.1:51234/abc-secret to continue')).not.toContain(
      '127.0.0.1'
    )
  })

  it('looks for tsh where each system installs it', () => {
    expect(
      tshCandidates('win32', { Path: 'C:\\bin', ProgramFiles: 'C:\\Program Files' })
    ).toContain('C:\\Program Files\\Teleport\\tsh.exe')
    expect(tshCandidates('darwin', { PATH: '' })).toContain(
      '/Applications/tsh.app/Contents/MacOS/tsh'
    )
  })
})

describe('Teleport keys for ssh2', () => {
  it.each(['ec', 'rsa', 'ed25519'] as const)('reads a PKCS#8 %s key from tsh', (type) => {
    const { privateKey } =
      type === 'ec'
        ? generateKeyPairSync('ec', { namedCurve: 'P-256' })
        : type === 'rsa'
          ? generateKeyPairSync('rsa', { modulusLength: 2048 })
          : generateKeyPairSync('ed25519')
    const key = toSsh2PrivateKey(privateKey.export({ type: 'pkcs8', format: 'pem' }) as string)
    const sig = key.sign(Buffer.from('north'))
    expect(key.verify(Buffer.from('north'), sig)).toBe(true)
  })

  it('reads the host CAs from known_hosts', () => {
    const cas = hostCertificateAuthorities(
      '@cert-authority north-poc,*.north-poc ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFFXkZs type=host\nfoo ssh-rsa AAAA\n'
    )
    expect(cas).toHaveLength(1)
  })
})
