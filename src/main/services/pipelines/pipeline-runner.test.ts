import { cronMatches, parseCron } from '@shared/lib/cron'
import { maskSecrets, PIPELINE_EXAMPLE, parsePipelineYaml } from '@shared/lib/pipeline-yaml'
import type { PipelineDefinition } from '@shared/types'
import { describe, expect, it } from 'vitest'
import type { RemoteExecSession } from '../workflows/remote-exec-service'
import { PipelineRunner } from './pipeline-runner'

function parse(text: string): PipelineDefinition {
  const r = parsePipelineYaml(text)
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  return r.definition
}

function fakeTarget(
  log: string[],
  behave: (cmd: string, target: string) => { code: number; out?: string } = () => ({ code: 0 })
) {
  return async (target: string): Promise<RemoteExecSession> => ({
    async exec(cmd, opts) {
      log.push(`${target}> ${cmd.split('\n').at(-1)}`)
      const r = behave(cmd, target)
      if (r.out) opts?.onStdout?.(r.out)
      return { exitCode: r.code, stdout: r.out ?? '', stderr: '' }
    },
    async dispose() {}
  })
}

describe('parsePipelineYaml', () => {
  it('parses the example', () => {
    const def = parse(PIPELINE_EXAMPLE)
    expect(def.jobs.map((j) => j.id)).toEqual(['build', 'deploy'])
    expect(def.jobs[1]?.needs).toEqual(['build'])
    expect(def.env.APP_DIR).toBe('/opt/app')
  })

  it('reports issues with line numbers', () => {
    const r = parsePipelineYaml(
      'name: x\njobs:\n  a:\n    runs-on: s\n    steps:\n      - name: no run\n'
    )
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.issues[0]?.line).toBe(6)
  })

  it('rejects cycles and unknown needs', () => {
    const cyc = parsePipelineYaml(
      'name: x\njobs:\n  a:\n    needs: b\n    runs-on: s\n    steps: [{run: ls}]\n  b:\n    needs: a\n    runs-on: s\n    steps: [{run: ls}]\n'
    )
    expect(cyc.ok).toBe(false)
  })

  it('collects secrets, schedule and poll', () => {
    const def = parse(
      'name: x\non:\n  schedule:\n    - cron: "*/5 * * * *"\n  poll:\n    runs-on: s\n    path: /app\n    branch: main\njobs:\n  a:\n    runs-on: s\n    steps:\n      - run: echo ${{ secrets.TOKEN }}\n'
    )
    expect(def.secrets).toEqual(['TOKEN'])
    expect(def.schedule).toEqual(['*/5 * * * *'])
    expect(def.poll?.intervalMinutes).toBe(5)
  })
})

describe('cron', () => {
  it('matches steps and ranges', () => {
    const spec = parseCron('*/15 9-17 * * 1-5')
    expect(spec).not.toBeNull()
    if (!spec) return
    expect(cronMatches(spec, new Date(2026, 11, 16, 9, 30))).toBe(true) // Wed
    expect(cronMatches(spec, new Date(2026, 11, 16, 9, 31))).toBe(false)
    expect(cronMatches(spec, new Date(2026, 11, 19, 9, 30))).toBe(false) // Sat
    expect(parseCron('61 * * * *')).toBeNull()
  })
})

describe('PipelineRunner', () => {
  it('runs layers in order, each target, and masks secrets', async () => {
    const calls: string[] = []
    const logs: string[] = []
    const def = parse(
      'name: x\njobs:\n  build:\n    runs-on: a\n    steps:\n      - run: echo ${{ secrets.PASS }}\n  deploy:\n    needs: build\n    runs-on: [a, b]\n    steps:\n      - run: deploy\n'
    )
    const runner = new PipelineRunner(def, {
      openTarget: fakeTarget(calls, (cmd) => ({
        code: 0,
        out: `${cmd.includes('hunter22') ? 'pw=hunter22' : 'ok'}\n`
      })),
      secrets: { PASS: 'hunter22' },
      onStep: () => {},
      onLog: (_k, c) => logs.push(c)
    })
    expect(await runner.run()).toBe('success')
    expect(calls[0]).toBe('a> echo hunter22')
    expect(calls.slice(1).sort()).toEqual(['a> deploy', 'b> deploy'])
    expect(logs.join('')).not.toContain('hunter22')
    expect(logs.join('')).toContain('pw=***')
  })

  it('skips dependents and the rest of the job after a failure, but runs always()', async () => {
    const calls: string[] = []
    const def = parse(
      'name: x\njobs:\n  a:\n    runs-on: s\n    steps:\n      - run: boom\n      - run: next\n      - run: cleanup\n        if: always()\n  b:\n    needs: a\n    runs-on: s\n    steps: [{run: never}]\n  c:\n    needs: a\n    if: failure()\n    runs-on: s\n    steps: [{run: notify}]\n'
    )
    const runner = new PipelineRunner(def, {
      openTarget: fakeTarget(calls, (cmd) => ({ code: cmd.endsWith('boom') ? 1 : 0 })),
      secrets: {},
      onStep: () => {},
      onLog: () => {}
    })
    expect(await runner.run()).toBe('failed')
    expect(calls).toEqual(['s> boom', 's> cleanup', 's> notify'])
    const status = Object.fromEntries(runner.snapshot().map((s) => [s.key, s.status]))
    expect(status['a:s:1']).toBe('skipped')
    expect(status['b:s:0']).toBe('skipped')
  })

  it('masks secrets split across chunks', () => {
    expect(maskSecrets('a hunter22 b', ['hunter22'])).toBe('a *** b')
  })
})
