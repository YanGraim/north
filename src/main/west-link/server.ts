import { randomUUID } from 'node:crypto'
import { createServer, type Server, type Socket } from 'node:net'
import type { WestRequest } from '@shared/ipc'
import { IdSchema, WorkspaceIdSchema } from '@shared/types'
import { z } from 'zod'
import type { WestCatalog } from './catalog'
import {
  agree,
  createLine,
  createSealer,
  type Hello,
  keepsCommit,
  LINK_VERSION,
  type Line,
  newIdentity,
  newNonce
} from './channel'

export type StoredLink = { id: string; key: string; createdAt: string }
export type WestLinkDeps = {
  read(): StoredLink | null
  save(link: StoredLink): void
  remove(): void
  catalog: WestCatalog
  /** Hands it to the screen of North. False when another one is still waiting there. */
  request(request: WestRequest): boolean
  /** Asks the person. The signal says that West gave up. */
  confirm(code: string, signal: AbortSignal): Promise<boolean>
}

const MAX_MESSAGE = 4096
const MAX_CONVERSATIONS = 8
const REPLY_MS = 10_000
/** After a refusal, so a program cannot keep opening the question. */
const PAUSE_MS = 30_000

const PairSchema = z.strictObject({ v: z.literal(LINK_VERSION), pair: z.string().max(100) })
const HelloSchema = z.strictObject({ key: z.string().max(100), nonce: z.string().max(100) })
const TalkSchema = z.strictObject({
  v: z.literal(LINK_VERSION),
  link: z.uuid(),
  nonce: z.string().max(100)
})
const SealedSchema = z.strictObject({ sealed: z.string().max(MAX_MESSAGE) })
const target = { workspace: WorkspaceIdSchema, server: IdSchema }
/** Everything that West can ask. There is no way to send a command, an address or a text. */
const AskSchema = z.discriminatedUnion('ask', [
  z.strictObject({ ask: z.literal('clients') }),
  z.strictObject({ ask: z.literal('servers'), workspace: WorkspaceIdSchema, client: IdSchema }),
  z.strictObject({ ask: z.literal('open'), ...target }),
  z.strictObject({ ask: z.literal('run'), ...target, workflow: IdSchema }),
  z.strictObject({ ask: z.literal('forget') })
])
type Ask = z.infer<typeof AskSchema>

export function createWestLink(deps: WestLinkDeps, now: () => number = Date.now): Server {
  let asking = false
  let pausedUntil = 0

  async function pair(socket: Socket, line: Line, commit: string): Promise<void> {
    if (asking || now() < pausedUntil) {
      line.send({ busy: true })
      return
    }
    asking = true
    try {
      const { hello, privateKey } = newIdentity()
      line.send(hello)
      const west: Hello = HelloSchema.parse(await line.next(REPLY_MS))
      if (!keepsCommit(west, commit)) return
      const { key, code } = agree(privateKey, west, hello, 'north')
      const gone = new AbortController()
      const giveUp = (): void => gone.abort()
      socket.once('close', giveUp)
      const accepted = await deps.confirm(code, gone.signal)
      socket.off('close', giveUp)
      if (gone.signal.aborted || socket.destroyed) return
      if (!accepted) {
        pausedUntil = now() + PAUSE_MS
        line.send({ refused: true })
        return
      }
      const id = randomUUID()
      deps.save({ id, key: key.toString('base64'), createdAt: new Date(now()).toISOString() })
      line.send({ sealed: createSealer(key, west.nonce, hello.nonce, 'north').seal({ link: id }) })
    } finally {
      asking = false
    }
  }

  async function answer(ask: Ask): Promise<object> {
    if (ask.ask === 'clients') return { workspaces: await deps.catalog.workspaces() }
    if (ask.ask === 'forget') {
      deps.remove()
      return {}
    }
    try {
      if (ask.ask === 'servers') {
        const servers = await deps.catalog.servers(ask.workspace, ask.client)
        return servers ? { servers } : { failed: 'missing' }
      }
      const workflowId = ask.ask === 'run' ? ask.workflow : null
      if (!(await deps.catalog.exists(ask.workspace, ask.server, workflowId))) {
        return { failed: 'missing' }
      }
      const request = { workspaceId: ask.workspace, connectionId: ask.server, workflowId }
      return deps.request(request) ? {} : { failed: 'busy' }
    } catch {
      // Signed out of the organization, or its server does not answer.
      return { failed: 'unavailable' }
    }
  }

  async function talk(line: Line, { link, nonce }: z.infer<typeof TalkSchema>): Promise<void> {
    const known = deps.read()
    if (known?.id !== link) {
      line.send({ unknown: true })
      return
    }
    const mine = newNonce()
    const sealer = createSealer(Buffer.from(known.key, 'base64'), nonce, mine, 'north')
    line.send({ nonce: mine })
    // Only who has the key gets past this line.
    const { sealed } = SealedSchema.parse(await line.next(REPLY_MS))
    const ask = AskSchema.parse(sealer.open(sealed))
    line.send({ sealed: sealer.seal(await answer(ask)) })
  }

  const server = createServer((socket) => {
    const line = createLine(socket, MAX_MESSAGE)
    void (async () => {
      const first = await line.next(REPLY_MS)
      if ('pair' in first) await pair(socket, line, PairSchema.parse(first).pair)
      else await talk(line, TalkSchema.parse(first))
      socket.end()
    })().catch(() => {
      // A wrong message gets no answer: an explanation would only help who is trying.
      socket.destroy()
    })
  })
  server.maxConnections = MAX_CONVERSATIONS
  return server
}
