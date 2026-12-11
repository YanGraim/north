import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { IpcChannels } from '@shared/ipc'
import { describe, expect, it } from 'vitest'

/** Preload + main must expose every containers channel (the Cypress harness mocks window.north). */
describe('containers IPC surface', () => {
  const root = resolve(__dirname, '../../..')
  const preloadSrc = readFileSync(resolve(root, 'src/preload/index.ts'), 'utf8')
  const mainSrc = readFileSync(resolve(root, 'src/main/ipc/containers.ts'), 'utf8')
  const handlersSrc = readFileSync(resolve(root, 'src/main/ipc/handlers.ts'), 'utf8')

  const invokes = [
    ['CONTAINERS_STATUS', 'status'],
    ['CONTAINERS_LIST', 'list'],
    ['CONTAINERS_STATS', 'stats'],
    ['CONTAINERS_ACT', 'act'],
    ['CONTAINERS_SET_MEMORY_LIMIT', 'setMemoryLimit'],
    ['CONTAINERS_REMOVE_STALE', 'removeStale']
  ] as const

  it('preload invokes and main handles every containers channel', () => {
    const block = preloadSrc.slice(preloadSrc.indexOf('  containers: {'))
    for (const [key, method] of invokes) {
      expect(IpcChannels[key]).toMatch(/^containers:/)
      expect(block, `preload missing ${method}`).toMatch(
        new RegExp(
          `${method}:\\s*\\([^)]*\\)\\s*=>\\s*ipcRenderer\\.invoke\\(IpcChannels\\.${key}\\b`
        )
      )
      expect(mainSrc, `handler missing ${key}`).toContain(`IpcChannels.${key},`)
    }
  })

  it('log streams use a dedicated MessagePort', () => {
    expect(mainSrc).toContain('new MessageChannelMain()')
    expect(mainSrc).toContain('IpcChannels.CONTAINERS_LOGS_PORT')
    expect(preloadSrc).toContain('IpcChannels.CONTAINERS_LOGS_PORT')
    expect(preloadSrc).toContain('IpcChannels.CONTAINERS_LOGS_CLOSE')
    expect(handlersSrc).toContain('registerContainerHandlers()')
  })
})
