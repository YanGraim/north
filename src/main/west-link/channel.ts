import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createPublicKey,
  diffieHellman,
  generateKeyPairSync,
  hkdfSync,
  type KeyObject,
  randomBytes,
  timingSafeEqual
} from 'node:crypto'
import type { Socket } from 'node:net'
import { homedir, userInfo } from 'node:os'
import { join } from 'node:path'

/**
 * The conversation between North and West (ADR 0026). The same file lives in both apps.
 *
 * Any program of this person can open the channel, or pretend to be North when it is closed.
 * So the first time both show a code made from the keys they exchanged, and from then on
 * everything is sealed with a key that never goes through it.
 */
export const LINK_VERSION = 1
const KEY_BYTES = 32
const NONCE_BYTES = 32
const TAG_BYTES = 16
const MAX_WAITING = 4

const digest = (...parts: (string | Buffer)[]): Buffer => {
  const hash = createHash('sha256')
  // With the size of each part, two different lists never give the same result.
  for (const part of parts) {
    const bytes = Buffer.from(part)
    const size = Buffer.alloc(4)
    size.writeUInt32BE(bytes.length)
    hash.update(size).update(bytes)
  }
  return hash.digest()
}
const derive = (key: Buffer, salt: Buffer, use: string): Buffer =>
  Buffer.from(hkdfSync('sha256', key, salt, `north-west-link ${use}`, KEY_BYTES))

/**
 * A pipe on Windows, with one name for each person of the computer. It is not a secret.
 * On macOS and Linux, a socket in a folder that only this person opens.
 */
export function linkAddress(isPackaged: boolean): string {
  if (process.platform !== 'win32') {
    return join(homedir(), '.north-west', isPackaged ? 'link.sock' : 'link-dev.sock')
  }
  const person = digest(userInfo().username, homedir().toLowerCase()).toString('hex').slice(0, 24)
  return `\\\\.\\pipe\\north-west-link-${person}${isPackaged ? '' : '-dev'}`
}

export const newNonce = (): string => randomBytes(NONCE_BYTES).toString('base64')

export function bytesOf(value: unknown, size: number): Buffer {
  const bytes = typeof value === 'string' ? Buffer.from(value, 'base64') : Buffer.alloc(0)
  if (bytes.length !== size) throw new Error('invalid link message')
  return bytes
}

export type Hello = { key: string; nonce: string }
const SPKI_BYTES = 44

/** What one side shows of itself. The private key stays in memory, only for this time. */
export function newIdentity(): { hello: Hello; privateKey: KeyObject } {
  const { publicKey, privateKey } = generateKeyPairSync('x25519')
  const key = publicKey.export({ type: 'spki', format: 'der' }).toString('base64')
  return { hello: { key, nonce: newNonce() }, privateKey }
}

/** Sent before seeing the other key, so nobody can try keys until the code matches. */
export const commitTo = ({ key, nonce }: Hello): string =>
  digest('commit', bytesOf(key, SPKI_BYTES), bytesOf(nonce, NONCE_BYTES)).toString('base64')

export function keepsCommit(hello: Hello, commit: unknown): boolean {
  return timingSafeEqual(Buffer.from(commitTo(hello), 'base64'), bytesOf(commit, KEY_BYTES))
}

/** The key that both keep, and the code that the person compares. */
export function agree(
  privateKey: KeyObject,
  west: Hello,
  north: Hello,
  me: 'west' | 'north'
): { key: Buffer; code: string } {
  const parts = [west, north].flatMap(({ key, nonce }) => [
    bytesOf(key, SPKI_BYTES),
    bytesOf(nonce, NONCE_BYTES)
  ])
  const transcript = digest('pair', ...parts)
  const other = me === 'west' ? north.key : west.key
  const publicKey = createPublicKey({
    key: bytesOf(other, SPKI_BYTES),
    type: 'spki',
    format: 'der'
  })
  const secret = diffieHellman({ privateKey, publicKey })
  const code = String(digest('code', transcript).readUInt32BE(0) % 1_000_000).padStart(6, '0')
  return { key: derive(secret, transcript, 'key'), code: `${code.slice(0, 3)} ${code.slice(3)}` }
}

export type Sealer = { seal(value: unknown): string; open(text: unknown): unknown }

/** Seals one conversation. What was changed, repeated or sealed by someone else does not open. */
export function createSealer(
  key: Buffer,
  westNonce: string,
  northNonce: string,
  me: 'west' | 'north'
): Sealer {
  const salt = digest('talk', bytesOf(westNonce, NONCE_BYTES), bytesOf(northNonce, NONCE_BYTES))
  const keys = { west: derive(key, salt, 'west'), north: derive(key, salt, 'north') }
  const other = me === 'west' ? 'north' : 'west'
  const counters = { west: 0, north: 0 }
  const nextIv = (side: 'west' | 'north'): Buffer => {
    const iv = Buffer.alloc(12)
    iv.writeUInt32BE(counters[side]++, 8)
    return iv
  }
  return {
    seal(value) {
      const cipher = createCipheriv('aes-256-gcm', keys[me], nextIv(me))
      const text = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
      return Buffer.concat([text, cipher.getAuthTag()]).toString('base64')
    },
    open(text) {
      const bytes = Buffer.from(typeof text === 'string' ? text : '', 'base64')
      if (bytes.length <= TAG_BYTES) throw new Error('invalid link message')
      const decipher = createDecipheriv('aes-256-gcm', keys[other], nextIv(other))
      decipher.setAuthTag(bytes.subarray(-TAG_BYTES))
      const plain = [decipher.update(bytes.subarray(0, -TAG_BYTES)), decipher.final()]
      return JSON.parse(Buffer.concat(plain).toString('utf8'))
    }
  }
}

export type Message = Record<string, unknown>
export type Line = { send(message: Message): void; next(waitMs: number): Promise<Message> }

/** One JSON object in each line, with a limit of size and of time. */
export function createLine(socket: Socket, maxBytes: number): Line {
  const ready: Message[] = []
  let pending: { resolve(message: Message): void; reject(error: Error): void } | null = null
  let failure: Error | null = null
  let rest = ''
  const refuse = (reason: string): void => {
    fail(new Error(reason))
    socket.destroy()
  }
  const fail = (error: Error): void => {
    failure ??= error
    pending?.reject(failure)
    pending = null
  }
  socket.setEncoding('utf8')
  socket.on('data', (chunk: string) => {
    const lines = (rest + chunk).split('\n')
    rest = lines.pop() ?? ''
    if ([rest, ...lines].some((line) => line.length > maxBytes)) {
      refuse('link message too big')
      return
    }
    for (const line of lines) {
      let message: unknown
      try {
        message = JSON.parse(line)
      } catch {
        message = null
      }
      if (typeof message !== 'object' || message === null || Array.isArray(message)) {
        refuse('invalid link message')
        return
      }
      if (pending) {
        pending.resolve(message as Message)
        pending = null
      } else if (ready.length < MAX_WAITING) ready.push(message as Message)
      else {
        refuse('too many link messages')
        return
      }
    }
  })
  socket.on('error', fail)
  socket.on('close', () => fail(new Error('link closed')))
  return {
    send: (message) => void socket.write(`${JSON.stringify(message)}\n`),
    next(waitMs) {
      const message = ready.shift()
      if (message) return Promise.resolve(message)
      if (failure) return Promise.reject(failure)
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          refuse('link timeout')
        }, waitMs)
        pending = {
          resolve(value) {
            clearTimeout(timer)
            resolve(value)
          },
          reject(error) {
            clearTimeout(timer)
            reject(error)
          }
        }
      })
    }
  }
}
