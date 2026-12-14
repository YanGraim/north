import { randomUUID } from 'node:crypto'
import { createServer, type Server, type Socket } from 'node:net'
import type { Connection, TunnelSpec, TunnelState } from '@shared/types'
import { Client } from 'ssh2'
import { attachKeyboardInteractivePassword, buildSshConnectConfig } from '../protocols/ssh-auth'

type HostKeyInfo = {
  host: string
  port: number
  keyType: string
  fingerprint: string
  hostKey: Uint8Array
}

export type TunnelDeps = {
  target: (connectionId: string) => Promise<{
    connection: Connection
    resolveSecret: (ref: string) => Promise<string>
  } | null>
  prepareVpn: (connection: Connection, leaseId: string) => Promise<void>
  releaseVpn: (leaseId: string) => void
  confirmHostKey: (leaseId: string, info: HostKeyInfo) => Promise<boolean>
  onChange: () => void
}

type Active = {
  state: TunnelState
  server: Server | null
  client: Client
  sockets: Set<Socket>
}

/** The loopback address is fixed on purpose (ADR 0023): no other machine reaches a tunnel. */
export const TUNNEL_BIND_HOST = '127.0.0.1'

export class TunnelService {
  private readonly active = new Map<string, Active>()

  constructor(private readonly deps: TunnelDeps) {}

  list(): TunnelState[] {
    return [...this.active.values()].map((a) => ({ ...a.state }))
  }

  async start(spec: TunnelSpec): Promise<TunnelState> {
    if ([...this.active.values()].some((a) => a.state.localPort === spec.localPort)) {
      throw new Error('PORT_IN_USE')
    }
    const target = await this.deps.target(spec.connectionId)
    if (!target) throw new Error('CONNECTION_NOT_FOUND')
    if (target.connection.protocol !== 'ssh') throw new Error('NOT_SSH')

    const id = randomUUID()
    const entry: Active = {
      state: {
        ...spec,
        id,
        status: 'starting',
        connections: 0,
        errorCode: null,
        startedAt: new Date().toISOString()
      },
      server: null,
      client: new Client(),
      sockets: new Set()
    }
    this.active.set(id, entry)
    this.deps.onChange()

    try {
      await this.deps.prepareVpn(target.connection, id)
      const config = await buildSshConnectConfig({
        connection: target.connection,
        sessionId: `tunnel-${id}`,
        resolveSecret: target.resolveSecret,
        verifyHostKey: (info) => this.deps.confirmHostKey(id, info)
      })
      if (target.connection.authMethod === 'password' && config.password) {
        attachKeyboardInteractivePassword(entry.client, config.password)
      }
      await new Promise<void>((resolve, reject) => {
        entry.client.once('ready', () => resolve())
        entry.client.once('error', reject)
        entry.client.connect(config)
      })
      entry.client.on('close', () => void this.stop(id))
      entry.client.on('error', () => void this.stop(id))

      entry.server = createServer((socket) => this.pipe(entry, socket))
      await new Promise<void>((resolve, reject) => {
        entry.server?.once('error', (err: NodeJS.ErrnoException) =>
          reject(new Error(err.code === 'EADDRINUSE' ? 'PORT_IN_USE' : 'LISTEN_FAILED'))
        )
        entry.server?.listen(spec.localPort, TUNNEL_BIND_HOST, () => resolve())
      })
      entry.state.status = 'open'
      this.deps.onChange()
      return { ...entry.state }
    } catch (error) {
      await this.stop(id)
      const code =
        error instanceof Error && /^[A-Z_]+$/.test(error.message) ? error.message : 'SSH_FAILED'
      throw new Error(code)
    }
  }

  private pipe(entry: Active, socket: Socket): void {
    entry.sockets.add(socket)
    entry.state.connections = entry.sockets.size
    this.deps.onChange()
    const done = (): void => {
      if (!entry.sockets.delete(socket)) return
      entry.state.connections = entry.sockets.size
      this.deps.onChange()
    }
    socket.on('close', done)
    socket.on('error', () => socket.destroy())
    entry.client.forwardOut(
      socket.remoteAddress ?? TUNNEL_BIND_HOST,
      socket.remotePort ?? 0,
      entry.state.remoteHost,
      entry.state.remotePort,
      (err, stream) => {
        if (err) {
          socket.destroy()
          return
        }
        socket.pipe(stream).pipe(socket)
        stream.on('close', () => socket.destroy())
        stream.on('error', () => socket.destroy())
      }
    )
  }

  async stop(id: string): Promise<void> {
    const entry = this.active.get(id)
    if (!entry) return
    this.active.delete(id)
    for (const s of entry.sockets) s.destroy()
    entry.sockets.clear()
    await new Promise<void>((resolve) =>
      entry.server ? entry.server.close(() => resolve()) : resolve()
    )
    entry.client.end()
    entry.client.destroy()
    this.deps.releaseVpn(id)
    this.deps.onChange()
  }

  async stopAll(): Promise<void> {
    await Promise.all([...this.active.keys()].map((id) => this.stop(id)))
  }
}
