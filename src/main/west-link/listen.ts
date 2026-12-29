import { chmodSync, lstatSync, mkdirSync, rmSync } from 'node:fs'
import { connect, type Server } from 'node:net'
import { dirname } from 'node:path'

/** True when some program answers there. */
function answers(address: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const socket = connect(address)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ECONNREFUSED' || error.code === 'ENOENT') resolve(false)
      else reject(error)
    })
  })
}

/** The folder is what keeps the other people of the computer away from the socket. */
async function prepare(address: string): Promise<void> {
  const folder = dirname(address)
  mkdirSync(folder, { recursive: true, mode: 0o700 })
  const found = lstatSync(folder)
  if (!found.isDirectory() || found.uid !== process.getuid?.()) {
    throw new Error('the folder of the link belongs to someone else')
  }
  chmodSync(folder, 0o700)

  const old = lstatSync(address, { throwIfNoEntry: false })
  if (!old) return
  if (!old.isSocket()) throw new Error('the address of the link is not a socket')
  if (await answers(address)) throw new Error('the link is already open in another North')
  // Left behind by a North that did not close normally.
  rmSync(address, { force: true })
}

export async function listenForWest(server: Server, address: string): Promise<void> {
  if (process.platform !== 'win32') await prepare(address)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(address, () => {
      server.off('error', reject)
      resolve()
    })
  })
}
