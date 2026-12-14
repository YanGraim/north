import { execFile, spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import os from 'node:os'
import type { ContainerHostOs } from '@shared/types'
import type { CommandRunner, CommandSpawner, StreamExit, StreamHandle } from './docker-cli'
import type { DetectDeps } from './engine-detect'

const MAX_BUFFER = 32 * 1024 * 1024
const STDERR_KEEP = 8 * 1024

export function hostOs(): ContainerHostOs {
  return process.platform === 'darwin' || process.platform === 'win32' ? process.platform : 'linux'
}

export function nodeDetectDeps(): DetectDeps {
  return {
    platform: hostOs(),
    env: process.env,
    home: os.homedir(),
    exists: (path) => {
      try {
        return existsSync(path)
      } catch {
        return false
      }
    }
  }
}

function childEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  return { ...process.env, ...extra }
}

/** execFile with an argv array: no shell, so no interpolation of anything. */
export const nodeRunner: CommandRunner = (file, args, options) =>
  new Promise((resolve) => {
    execFile(
      file,
      args,
      {
        env: childEnv(options.env),
        timeout: options.timeoutMs,
        maxBuffer: MAX_BUFFER,
        encoding: 'buffer',
        windowsHide: true,
        shell: false
      },
      (error, stdout, stderr) => {
        const err = error as (NodeJS.ErrnoException & { killed?: boolean; code?: unknown }) | null
        const spawnError = err && typeof err.code === 'string' ? err.code : undefined
        resolve({
          exitCode: err ? (typeof err.code === 'number' ? err.code : null) : 0,
          stdout: new Uint8Array(stdout ?? []),
          stderr: new Uint8Array(stderr ?? []),
          timedOut: Boolean(err?.killed && !spawnError),
          spawnError
        })
      }
    )
  })

export const nodeSpawner: CommandSpawner = (file, args, options) => {
  const child = spawn(file, args, {
    env: childEnv(options.env),
    windowsHide: true,
    shell: false,
    stdio: ['ignore', 'pipe', 'pipe']
  })
  const dataListeners: ((chunk: Uint8Array) => void)[] = []
  const exitListeners: ((exit: StreamExit) => void)[] = []
  let stderrTail = Buffer.alloc(0)
  let exited = false
  const finish = (exit: StreamExit): void => {
    if (exited) return
    exited = true
    for (const listener of exitListeners) listener(exit)
  }
  const forward = (chunk: Buffer): void => {
    for (const listener of dataListeners) listener(new Uint8Array(chunk))
  }
  child.stdout?.on('data', forward)
  child.stderr?.on('data', (chunk: Buffer) => {
    stderrTail = Buffer.concat([stderrTail, chunk]).subarray(-STDERR_KEEP)
    forward(chunk)
  })
  child.on('error', () => finish({ exitCode: 1, stderr: new Uint8Array(stderrTail) }))
  child.on('close', (code) => finish({ exitCode: code, stderr: new Uint8Array(stderrTail) }))
  const handle: StreamHandle = {
    onData: (listener) => {
      dataListeners.push(listener)
    },
    onExit: (listener) => {
      exitListeners.push(listener)
    },
    kill: () => {
      if (!exited) child.kill()
    }
  }
  return handle
}
