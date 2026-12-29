import { spawnSync } from 'node:child_process'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync, mkdtempSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { connect, createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { WestRequest } from '@shared/ipc'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  agree,
  commitTo,
  createLine,
  createSealer,
  type Line,
  newIdentity,
  newNonce
} from './channel'
import { westLinkCopy } from './copy'
import { listenForWest } from './listen'
import { createWestLink, type StoredLink } from './server'

const WORKSPACES = [
  {
    id: 'local',
    name: 'Pessoal',
    organization: false,
    available: true,
    clients: [{ id: randomUUID(), name: 'Porto Azul', color: '#3d8bfd' }]
  }
]
const SERVER = {
  id: randomUUID(),
  name: 'web-01',
  environment: 'Produção',
  group: 'Site',
  workflows: [{ id: randomUUID(), name: 'Deploy' }]
}
const target = { workspace: 'local', server: SERVER.id }
const WAIT = 2_000
const open: { close(): void }[] = []
afterEach(() => {
  for (const item of open.splice(0)) item.close()
})

type Setup = {
  address: string
  codes: string[]
  link: StoredLink | null
  answer: (code: string, signal: AbortSignal) => Promise<boolean>
  time: number
  requests: WestRequest[]
  waiting: boolean
  offline: boolean
}

async function start(): Promise<Setup> {
  const name = `west-link-${randomUUID()}`
  const address = process.platform === 'win32' ? `\\\\.\\pipe\\${name}` : join(tmpdir(), name)
  const setup: Setup = {
    address,
    codes: [],
    link: null,
    answer: async () => true,
    time: 1_000_000,
    requests: [],
    waiting: false,
    offline: false
  }
  const server: Server = createWestLink(
    {
      read: () => setup.link,
      save: (link) => {
        setup.link = link
      },
      remove: () => {
        setup.link = null
      },
      catalog: {
        workspaces: async () => WORKSPACES,
        servers: async (_workspace, client) => {
          if (setup.offline) throw new Error('signed out')
          return client === WORKSPACES[0].clients[0].id ? [SERVER] : null
        },
        exists: async (_workspace, server, workflow) =>
          server === SERVER.id && (workflow === null || workflow === SERVER.workflows[0].id)
      },
      request: (request) => {
        if (setup.waiting) return false
        setup.requests.push(request)
        return true
      },
      confirm: (code, signal) => {
        setup.codes.push(code)
        return setup.answer(code, signal)
      }
    },
    () => setup.time
  )
  await new Promise<void>((resolve) => server.listen(address, resolve))
  open.push(server)
  return setup
}

function dial({ address }: Setup): { socket: Socket; line: Line } {
  const socket = connect(address)
  open.push({ close: () => socket.destroy() })
  return { socket, line: createLine(socket, 1_000_000) }
}

async function pair(
  setup: Setup
): Promise<{ key: Buffer; code: string; last: unknown; id?: string }> {
  const { line } = dial(setup)
  const { hello, privateKey } = newIdentity()
  line.send({ v: 1, pair: commitTo(hello) })
  const north = (await line.next(WAIT)) as { key: string; nonce: string }
  line.send(hello)
  const { key, code } = agree(privateKey, hello, north, 'west')
  const last = await line.next(WAIT)
  if (!('sealed' in last)) return { key, code, last }
  const { link } = createSealer(key, hello.nonce, north.nonce, 'west').open(last.sealed) as {
    link: string
  }
  return { key, code, last, id: link }
}

async function ask(setup: Setup, id: string, key: Buffer, question: unknown): Promise<unknown> {
  const { line } = dial(setup)
  const nonce = newNonce()
  line.send({ v: 1, link: id, nonce })
  const north = await line.next(WAIT)
  if (!north.nonce) return north
  const sealer = createSealer(key, nonce, north.nonce as string, 'west')
  line.send({ sealed: sealer.seal(question) })
  return sealer.open((await line.next(WAIT)).sealed)
}

describe('west link', () => {
  it('shows the same code on both sides and then lists only names', async () => {
    const setup = await start()
    const { key, code, id } = await pair(setup)
    expect(code).toMatch(/^\d{3} \d{3}$/)
    expect(setup.codes).toEqual([code])
    expect(id).toBe(setup.link?.id)
    expect(await ask(setup, id as string, key, { ask: 'clients' })).toEqual({
      workspaces: WORKSPACES
    })
  })

  it('gives nothing to who does not have the key', async () => {
    const setup = await start()
    const { id } = await pair(setup)
    await expect(ask(setup, id as string, randomBytes(32), { ask: 'clients' })).rejects.toThrow()
    expect(await ask(setup, randomUUID(), randomBytes(32), { ask: 'clients' })).toEqual({
      unknown: true
    })
  })

  it('does not accept a conversation that was copied', async () => {
    const setup = await start()
    const { key, id } = await pair(setup)
    const nonce = newNonce()
    const first = dial(setup).line
    first.send({ v: 1, link: id, nonce })
    const { nonce: north } = await first.next(WAIT)
    const sealed = createSealer(key, nonce, north as string, 'west').seal({ ask: 'clients' })
    first.send({ sealed })
    await first.next(WAIT)
    const again = dial(setup).line
    again.send({ v: 1, link: id, nonce })
    await again.next(WAIT)
    again.send({ sealed })
    await expect(again.next(WAIT)).rejects.toThrow('link closed')
  })

  it('only answers the questions of the list', async () => {
    const setup = await start()
    const { key, id } = await pair(setup)
    for (const question of [
      { ask: 'passwords' },
      { ask: 'clients', more: 1 },
      'clients',
      null,
      { ask: 'open', ...target, command: 'rm -rf /' },
      { ask: 'open', workspace: '../local', server: SERVER.id },
      { ask: 'run', ...target },
      { ask: 'servers', workspace: 'local', client: "' OR 1=1" }
    ]) {
      await expect(ask(setup, id as string, key, question)).rejects.toThrow()
    }
  })

  it('lists servers, and hands a request to the screen without telling how it ended', async () => {
    const setup = await start()
    const { key, id } = await pair(setup)
    const talk = (question: unknown) => ask(setup, id as string, key, question)
    const client = WORKSPACES[0].clients[0].id
    expect(await talk({ ask: 'servers', workspace: 'local', client })).toEqual({
      servers: [SERVER]
    })
    const workflow = SERVER.workflows[0].id
    expect(await talk({ ask: 'open', ...target })).toEqual({})
    expect(await talk({ ask: 'run', ...target, workflow })).toEqual({})
    expect(setup.requests).toEqual([
      { workspaceId: 'local', connectionId: SERVER.id, workflowId: null },
      { workspaceId: 'local', connectionId: SERVER.id, workflowId: workflow }
    ])
    setup.waiting = true
    expect(await talk({ ask: 'open', ...target })).toEqual({ failed: 'busy' })
    setup.waiting = false
    // Nothing reaches the screen when it does not exist, or belongs to another server.
    expect(await talk({ ask: 'open', ...target, server: randomUUID() })).toEqual({
      failed: 'missing'
    })
    expect(await talk({ ask: 'run', ...target, workflow: randomUUID() })).toEqual({
      failed: 'missing'
    })
    setup.offline = true
    expect(await talk({ ask: 'servers', workspace: 'local', client })).toEqual({
      failed: 'unavailable'
    })
    expect(setup.requests).toHaveLength(2)
  })

  it('stops as soon as the person disconnects, on either side', async () => {
    const setup = await start()
    const first = await pair(setup)
    setup.link = null
    expect(await ask(setup, first.id as string, first.key, { ask: 'clients' })).toEqual({
      unknown: true
    })
    const second = await pair(setup)
    expect(await ask(setup, second.id as string, second.key, { ask: 'forget' })).toEqual({})
    expect(setup.link).toBeNull()
  })

  it('refuses a key other than the one it committed to, before asking the person', async () => {
    const setup = await start()
    const { line } = dial(setup)
    line.send({ v: 1, pair: commitTo(newIdentity().hello) })
    await line.next(WAIT)
    line.send(newIdentity().hello)
    await expect(line.next(WAIT)).rejects.toThrow('link closed')
    expect(setup.codes).toEqual([])
  })

  it('shows different codes when someone is in the middle', () => {
    const [west, north, spy] = [newIdentity(), newIdentity(), newIdentity()]
    const inWest = agree(west.privateKey, west.hello, spy.hello, 'west')
    const inNorth = agree(north.privateKey, spy.hello, north.hello, 'north')
    expect(inWest.key.equals(inNorth.key)).toBe(false)
    expect(inWest.code).not.toBe(inNorth.code)
  })

  it('asks one at a time, and waits after a refusal', async () => {
    const setup = await start()
    let answer: (value: boolean) => void = () => undefined
    setup.answer = () =>
      new Promise((resolve) => {
        answer = resolve
      })
    const first = pair(setup)
    await expect.poll(() => setup.codes.length).toBe(1)
    const busy = dial(setup).line
    busy.send({ v: 1, pair: commitTo(newIdentity().hello) })
    expect(await busy.next(WAIT)).toEqual({ busy: true })
    answer(false)
    expect((await first).last).toEqual({ refused: true })
    expect(setup.link).toBeNull()
    const early = dial(setup).line
    early.send({ v: 1, pair: commitTo(newIdentity().hello) })
    expect(await early.next(WAIT)).toEqual({ busy: true })
    setup.time += 31_000
    setup.answer = async () => true
    expect((await pair(setup)).id).toBe(setup.link?.id)
  })

  it('keeps nothing when West gives up during the question', async () => {
    const setup = await start()
    let gone = false
    setup.answer = (_code, signal) =>
      new Promise((resolve) => {
        signal.addEventListener('abort', () => {
          gone = true
          resolve(true)
        })
      })
    const { socket, line } = dial(setup)
    const { hello } = newIdentity()
    line.send({ v: 1, pair: commitTo(hello) })
    await line.next(WAIT)
    line.send(hello)
    await expect.poll(() => setup.codes.length).toBe(1)
    socket.destroy()
    await expect.poll(() => gone).toBe(true)
    expect(setup.link).toBeNull()
  })

  it('closes on garbage and on messages that are too big', async () => {
    const setup = await start()
    for (const text of [
      'nada\n',
      '[]\n',
      '{"v":2,"pair":"x"}\n',
      'x'.repeat(5000),
      '{}\n'.repeat(9)
    ]) {
      const { socket, line } = dial(setup)
      socket.write(text)
      await expect(line.next(WAIT)).rejects.toThrow()
    }
    expect((await pair(setup)).id).toBeDefined()
  })

  it('puts the code in the question of every language', () => {
    for (const locale of ['pt-BR', 'en', 'es'] as const) {
      expect(westLinkCopy(locale, '482 913').detail).toContain('482 913')
    }
  })
})

describe.skipIf(process.platform === 'win32')('socket of the link', () => {
  let home: string
  const at = (): string => join(home, 'folder', 'link.sock')
  const serve = async (address = at()): Promise<Server> => {
    const server = createServer((socket) => socket.end())
    open.push(server)
    await listenForWest(server, address)
    return server
  }
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'nw-'))
    open.push({ close: () => rmSync(home, { recursive: true, force: true }) })
  })

  it('stays in a folder that only this person opens, and goes away', async () => {
    const server = await serve()
    expect(statSync(join(home, 'folder')).mode & 0o777).toBe(0o700)
    await new Promise((resolve) => server.close(resolve))
    expect(existsSync(at())).toBe(false)
  })

  it('takes the place of a North that crashed, never of one that is open', async () => {
    await serve()
    await expect(serve()).rejects.toThrow('already open')

    const crashed = join(home, 'folder', 'old.sock')
    const code = `require('node:net').createServer().listen(${JSON.stringify(crashed)}, () => process.kill(process.pid, 'SIGKILL'))`
    spawnSync(process.execPath, ['-e', code])
    expect(existsSync(crashed)).toBe(true)
    await serve(crashed)
  })

  it('refuses what is not its folder or its socket', async () => {
    symlinkSync(tmpdir(), join(home, 'folder'))
    await expect(serve()).rejects.toThrow('someone else')
    const file = join(home, 'link.sock')
    writeFileSync(file, 'important')
    await expect(serve(file)).rejects.toThrow('not a socket')
    expect(existsSync(file)).toBe(true)
  })
})
