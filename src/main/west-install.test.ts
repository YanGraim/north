import { createHash } from 'node:crypto'
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { downloadWest, installWest, readWestRelease, type WestRelease } from './west-install'

const content = Buffer.from('West '.repeat(5000))
const sha512 = createHash('sha512').update(content).digest('base64')
const list = (name: string, extra = ''): string =>
  `version: 1.2.3\nfiles:\n  - url: ${name}\n    sha512: ${sha512}\n    size: ${content.length}\n${extra}`
const answer = (body: BodyInit | null, status = 200) =>
  vi.fn(async (_url: string, _init: { signal: AbortSignal }) => new Response(body, { status }))
const release: WestRelease = {
  version: '1.2.3',
  name: 'West-1.2.3.AppImage',
  size: content.length,
  sha512
}

let folder: string
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'north-west-test-'))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

describe('readWestRelease', () => {
  it.each([
    ['win32', 'x64', 'latest.yml', 'West-Instalador-1.2.3.exe'],
    ['darwin', 'arm64', 'latest-mac.yml', 'West-1.2.3-arm64-mac.zip'],
    ['linux', 'x64', 'latest-linux.yml', 'West-1.2.3.AppImage']
  ] as const)('finds the file for %s %s', async (platform, arch, file, name) => {
    const fetch = answer(list(name))
    expect(await readWestRelease(fetch, platform, arch)).toEqual({ ...release, name })
    expect(fetch.mock.calls[0][0]).toBe(
      `https://github.com/juancarlo99/west-releases/releases/latest/download/${file}`
    )
  })

  it('has nothing for the other computers, and does not even ask', async () => {
    const fetch = answer('')
    expect(await readWestRelease(fetch, 'darwin', 'x64')).toBeNull()
    expect(await readWestRelease(fetch, 'linux', 'arm64')).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('ignores names out of the pattern, and refuses a strange list', async () => {
    const strange = '../../West-Instalador-1.2.3.exe'
    expect(await readWestRelease(answer(list(strange)), 'win32', 'x64')).toBeNull()
    await expect(readWestRelease(answer('version: ../1'), 'win32', 'x64')).rejects.toThrow()
    await expect(readWestRelease(answer('', 404), 'win32', 'x64')).rejects.toThrow()
  })
})

describe('downloadWest', () => {
  const download = (fetch: ReturnType<typeof answer>, signal = new AbortController().signal) =>
    downloadWest(fetch, release, folder, signal, progress)
  const progress = vi.fn()

  it('saves the published file and tells the progress', async () => {
    const fetch = answer(content)
    const path = await download(fetch)
    expect(readFileSync(path).equals(content)).toBe(true)
    expect(progress).toHaveBeenLastCalledWith(100)
    expect(fetch.mock.calls[0][0]).toBe(
      'https://github.com/juancarlo99/west-releases/releases/download/v1.2.3/West-1.2.3.AppImage'
    )
  })

  it('refuses a file that was changed, cut or is too big', async () => {
    const changed = Buffer.from(content)
    changed[10] ^= 1
    for (const body of [changed, content.subarray(1), Buffer.concat([content, content])]) {
      rmSync(join(folder, release.name), { force: true })
      await expect(download(answer(body))).rejects.toMatchObject({ reason: 'changed' })
    }
  })

  it('tells a lost connection apart from giving up', async () => {
    await expect(download(answer(null, 500))).rejects.toMatchObject({ reason: 'download' })
    await expect(download(answer(content), AbortSignal.abort())).rejects.toMatchObject({
      reason: 'cancelled'
    })
  })
})

describe('installWest', () => {
  const places = () => ({ macFolders: [], appImage: join(folder, 'share', 'West.AppImage') })

  it('puts the AppImage in its place, ready to run', async () => {
    const file = join(folder, release.name)
    writeFileSync(file, content)
    await installWest(file, 'linux', places())
    expect(readFileSync(places().appImage).equals(content)).toBe(true)
    expect(readdirSync(join(folder, 'share'))).toEqual(['West.AppImage'])
    if (process.platform !== 'win32') expect(statSync(places().appImage).mode & 0o777).toBe(0o755)
  })

  it('leaves nothing behind when it fails', async () => {
    await expect(installWest(join(folder, 'no'), 'linux', places())).rejects.toMatchObject({
      reason: 'install'
    })
    expect(existsSync(places().appImage)).toBe(false)
    expect(readdirSync(join(folder, 'share'))).toEqual([])
  })
})
