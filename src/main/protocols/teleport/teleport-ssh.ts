import { createPrivateKey } from 'node:crypto'
import type { ConnectConfig } from 'ssh2'
import { utils } from 'ssh2'
import type { TeleportKeyMaterial, Tsh } from './tsh'

/** Host key algorithms a Teleport node offers (certificates first). */
export const TELEPORT_HOST_KEY_ALGORITHMS = [
  'ssh-ed25519-cert-v01@openssh.com',
  'ecdsa-sha2-nistp256-cert-v01@openssh.com',
  'ecdsa-sha2-nistp384-cert-v01@openssh.com',
  'ecdsa-sha2-nistp521-cert-v01@openssh.com',
  'rsa-sha2-512-cert-v01@openssh.com',
  'rsa-sha2-256-cert-v01@openssh.com',
  'ssh-ed25519',
  'ecdsa-sha2-nistp256',
  'rsa-sha2-512',
  'rsa-sha2-256'
] as const

type ParsedKey =
  ReturnType<typeof utils.parseKey> extends infer K ? Exclude<K, Error | unknown[]> : never

/** PEM from tsh (PKCS#8 or already traditional) into a key ssh2 can parse. */
export function toSsh2PrivateKey(pem: string): ParsedKey {
  const direct = utils.parseKey(pem)
  if (!(direct instanceof Error) && !Array.isArray(direct)) return direct as ParsedKey
  const key = createPrivateKey(pem)
  let converted: string | Buffer
  switch (key.asymmetricKeyType) {
    case 'ec':
      converted = key.export({ type: 'sec1', format: 'pem' })
      break
    case 'rsa':
      converted = key.export({ type: 'pkcs1', format: 'pem' })
      break
    case 'ed25519':
      converted = ed25519ToOpenSsh(key.export({ format: 'jwk' }) as { d: string; x: string })
      break
    default:
      throw new Error(`Teleport: tipo de chave não suportado (${key.asymmetricKeyType})`)
  }
  const parsed = utils.parseKey(converted)
  if (parsed instanceof Error) throw parsed
  return (Array.isArray(parsed) ? parsed[0] : parsed) as ParsedKey
}

function sshString(buf: Buffer | string): Buffer {
  const b = typeof buf === 'string' ? Buffer.from(buf) : buf
  const len = Buffer.alloc(4)
  len.writeUInt32BE(b.length)
  return Buffer.concat([len, b])
}

/** Unencrypted `openssh-key-v1` for an Ed25519 key given as JWK. */
function ed25519ToOpenSsh(jwk: { d: string; x: string }): string {
  const seed = Buffer.from(jwk.d, 'base64url')
  const pub = Buffer.from(jwk.x, 'base64url')
  const pubBlob = Buffer.concat([sshString('ssh-ed25519'), sshString(pub)])
  const check = Buffer.alloc(8, 0x4e)
  let priv = Buffer.concat([
    check,
    sshString('ssh-ed25519'),
    sshString(pub),
    sshString(Buffer.concat([seed, pub])),
    sshString('teleport')
  ])
  const pad = (8 - (priv.length % 8)) % 8
  priv = Buffer.concat([priv, Buffer.from(Array.from({ length: pad }, (_, i) => i + 1))])
  const count = Buffer.alloc(4)
  count.writeUInt32BE(1)
  const body = Buffer.concat([
    Buffer.from('openssh-key-v1\0'),
    sshString('none'),
    sshString('none'),
    sshString(''),
    count,
    sshString(pubBlob),
    sshString(priv)
  ])
  const b64 = body.toString('base64').replace(/.{1,70}/g, '$&\n')
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${b64}-----END OPENSSH PRIVATE KEY-----\n`
}

/** The user's certificate as the public half, the private key signing. */
export function certificateKey(material: TeleportKeyMaterial): ParsedKey {
  const real = toSsh2PrivateKey(material.privateKey)
  const [certType, certB64] = material.certificate.trim().split(/\s+/)
  if (!certType?.endsWith('-cert-v01@openssh.com') || !certB64) {
    throw new Error('Teleport: certificado SSH inválido; faça login de novo')
  }
  const blob = Buffer.from(certB64, 'base64')
  const key = Object.create(Object.getPrototypeOf(real)) as ParsedKey
  for (const sym of Object.getOwnPropertySymbols(real)) {
    ;(key as unknown as Record<symbol, unknown>)[sym] = (
      real as unknown as Record<symbol, unknown>
    )[sym]
  }
  Object.assign(key, real, {
    type: certType,
    getPublicSSH: () => blob,
    sign: (data: Buffer, algo?: string) => real.sign(data, algo)
  })
  return key
}

/**
 * The CA that signed an OpenSSH certificate (`signature key` field), as an
 * SSH public key blob; null when the blob is not a certificate.
 */
export function certificateSigningKey(blob: Buffer): Buffer | null {
  try {
    let p = 0
    const str = () => {
      const len = blob.readUInt32BE(p)
      const v = blob.subarray(p + 4, p + 4 + len)
      p += 4 + len
      return v
    }
    const type = str().toString()
    if (!type.endsWith('-cert-v01@openssh.com')) return null
    str() // nonce
    const base = type.replace('-cert-v01@openssh.com', '')
    const keyFields = base === 'ssh-ed25519' ? 1 : 2
    for (let i = 0; i < keyFields; i++) str()
    p += 8 // serial
    p += 4 // type
    str() // key id
    str() // principals
    p += 16 // valid after/before
    str() // critical options
    str() // extensions
    str() // reserved
    return Buffer.from(str())
  } catch {
    return null
  }
}

/** `@cert-authority` keys from tsh's known_hosts for this cluster. */
export function hostCertificateAuthorities(knownHosts: string): Buffer[] {
  const out: Buffer[] = []
  for (const line of knownHosts.split('\n')) {
    if (!line.startsWith('@cert-authority')) continue
    const parts = line.trim().split(/\s+/)
    const idx = parts.findIndex((p) => /^(ssh-|ecdsa-|rsa-)/.test(p))
    const b64 = idx > 0 ? parts[idx + 1] : undefined
    if (b64) out.push(Buffer.from(b64, 'base64'))
  }
  return out
}

/**
 * ssh2 settings for a connection through Teleport: `tsh proxy ssh` as the
 * socket, the Teleport certificate to sign in and the node's host certificate
 * checked against the cluster's host CA.
 */
export function teleportConnectConfig(opts: {
  tsh: Tsh
  material: TeleportKeyMaterial
  cluster: string
  login: string
  node: string
}): ConnectConfig {
  const key = certificateKey(opts.material)
  const authorities = hostCertificateAuthorities(opts.material.knownHosts)
  return {
    sock: opts.tsh.transport(opts.cluster, opts.login, opts.node),
    username: opts.login,
    readyTimeout: 30_000,
    authHandler: [
      { type: 'publickey', username: opts.login, key }
    ] as unknown as ConnectConfig['authHandler'],
    algorithms: {
      serverHostKey: [
        ...TELEPORT_HOST_KEY_ALGORITHMS
      ] as ConnectConfig['algorithms'] extends infer A
        ? A extends { serverHostKey?: infer H }
          ? H
          : never
        : never
    },
    hostVerifier: (hostKey: Buffer) => {
      const signer = certificateSigningKey(hostKey)
      // Without known CAs (older tsh layout) trust the proxy's TLS-verified tunnel.
      if (authorities.length === 0) return signer !== null
      return signer !== null && authorities.some((ca) => ca.equals(signer))
    }
  }
}
