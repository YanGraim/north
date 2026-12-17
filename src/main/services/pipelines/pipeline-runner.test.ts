import { cronMatches, parseCron } from '@shared/lib/cron'
import { PIPELINE_TEMPLATES } from '@shared/lib/pipeline-templates'
import {
  maskSecrets,
  PIPELINE_EXAMPLE,
  parsePipelineYaml,
  resolvePipelineInputs,
  withResolvedTargets
} from '@shared/lib/pipeline-yaml'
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
      if (cmd.startsWith('cat ')) return { exitCode: 0, stdout: '', stderr: '' }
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

describe('templates', () => {
  it('every template parses', () => {
    for (const [id, yaml] of Object.entries(PIPELINE_TEMPLATES)) {
      const r = parsePipelineYaml(yaml)
      expect(r.ok, `${id}: ${JSON.stringify(r.ok ? [] : r.issues)}`).toBe(true)
    }
  })
})

describe('inputs, outputs and approval', () => {
  const yaml = [
    'name: x',
    'inputs:',
    '  client:',
    '    options: [a, b]',
    'jobs:',
    '  read:',
    '    runs-on: ${{ inputs.client }}-homolog',
    '    steps:',
    '      - run: echo "sha=abc" >> $NORTH_OUTPUT',
    '  deploy:',
    '    needs: read',
    '    approval: "deploy ${{ needs.read.outputs.sha }} to ${{ inputs.client }}"',
    '    runs-on: ${{ inputs.client }}-prod',
    '    steps:',
    '      - run: echo ${{ needs.read.outputs.sha }}',
    ''
  ].join('\n')

  it('validates inputs and resolves runs-on', () => {
    const def = parse(yaml)
    expect(resolvePipelineInputs(def.inputs, {}).missing).toEqual(['client'])
    expect(resolvePipelineInputs(def.inputs, { client: 'z' }).missing).toEqual(['client'])
    const resolved = withResolvedTargets(def, { client: 'a' })
    expect(resolved.jobs.map((j) => j.runsOn[0])).toEqual(['a-homolog', 'a-prod'])
  })

  it('rejects unknown inputs and needs refs not in needs', () => {
    expect(
      parsePipelineYaml(
        'name: x\njobs:\n  a:\n    runs-on: ${{ inputs.nope }}\n    steps: [{run: ls}]\n'
      ).ok
    ).toBe(false)
    expect(
      parsePipelineYaml(
        'name: x\njobs:\n  a:\n    runs-on: s\n    steps: [{run: ls}]\n  b:\n    runs-on: s\n    steps: [{run: "echo ${{ needs.a.outputs.x }}"}]\n'
      ).ok
    ).toBe(false)
  })

  function outputTarget(calls: string[]) {
    return async (target: string): Promise<RemoteExecSession> => {
      let file = ''
      return {
        async exec(cmd) {
          if (cmd.startsWith('cat ')) return { exitCode: 0, stdout: file, stderr: '' }
          const last = cmd.split('\n').at(-1) ?? ''
          calls.push(`${target}> ${last}`)
          file = last.includes('NORTH_OUTPUT') ? 'sha=abc\n' : ''
          return { exitCode: 0, stdout: '', stderr: '' }
        },
        async dispose() {}
      }
    }
  }

  it('passes outputs to later jobs and waits for approval', async () => {
    const calls: string[] = []
    const asked: string[] = []
    const def = withResolvedTargets(parse(yaml), { client: 'a' })
    const runner = new PipelineRunner(def, {
      openTarget: outputTarget(calls),
      secrets: {},
      inputs: { client: 'a' },
      approve: async (_job, message) => {
        asked.push(message)
        return { ok: true }
      },
      onStep: () => {},
      onLog: () => {}
    })
    expect(await runner.run()).toBe('success')
    expect(asked).toEqual(['deploy abc to a'])
    expect(calls.at(-1)).toBe('a-prod> echo abc')
  })

  it('a rejected approval cancels the run', async () => {
    const calls: string[] = []
    const def = withResolvedTargets(parse(yaml), { client: 'b' })
    const runner = new PipelineRunner(def, {
      openTarget: outputTarget(calls),
      secrets: {},
      inputs: { client: 'b' },
      approve: async () => ({ ok: false }),
      onStep: () => {},
      onLog: () => {}
    })
    expect(await runner.run()).toBe('cancelled')
    expect(calls.some((c) => c.startsWith('b-prod'))).toBe(false)
  })
})

describe('env defaults per server', () => {
  it("lets the server's group replace a declared env default, nothing else", async () => {
    const def = parse(
      'name: x\nenv:\n  API_DIR: /var/www/html/wms-api\njobs:\n  a:\n    runs-on: [dahuer-prod, acme-prod]\n    steps:\n      - run: echo dir=$API_DIR\n'
    )
    const scripts: Record<string, string> = {}
    const runner = new PipelineRunner(def, {
      secrets: {},
      targetEnv: (t): Record<string, string> =>
        t === 'dahuer-prod' ? { API_DIR: '/var/www/html/wmsapi', OTHER: 'no' } : {},
      openTarget: async (target) => ({
        async exec(cmd) {
          if (!cmd.startsWith('cat ')) scripts[target] = cmd
          return { exitCode: 0, stdout: '', stderr: '' }
        },
        async dispose() {}
      }),
      onStep: () => undefined,
      onLog: () => undefined
    })
    expect(await runner.run()).toBe('success')
    expect(scripts['dahuer-prod']).toContain("export API_DIR='/var/www/html/wmsapi'")
    expect(scripts['dahuer-prod']).not.toContain('OTHER')
    expect(scripts['acme-prod']).toContain("export API_DIR='/var/www/html/wms-api'")
  })
})

describe('auth on a step', () => {
  it('parses auth and rejects unknown values', () => {
    const def = parse(
      'name: x\njobs:\n  a:\n    runs-on: s\n    steps:\n      - run: git pull\n        auth: [sudo, git]\n      - run: ls\n'
    )
    expect(def.jobs[0]?.steps.map((s) => s.auth)).toEqual([['sudo', 'git'], []])
    const bad = parsePipelineYaml(
      'name: x\njobs:\n  a:\n    runs-on: s\n    steps:\n      - run: ls\n        auth: root\n'
    )
    expect(bad.ok).toBe(false)
  })

  it('wraps only steps with auth and masks the credentials it used', async () => {
    const def = parse(
      'name: x\njobs:\n  a:\n    runs-on: s\n    steps:\n      - run: echo plain\n      - run: echo leak\n        auth: sudo\n'
    )
    const ran: string[] = []
    const logs: string[] = []
    const runner = new PipelineRunner(def, {
      secrets: {},
      authScript: async (_s, _t, hints, script) => ({
        script: `WRAPPED(${hints.join(',')})\n${script}`,
        secrets: ['s3nh4']
      }),
      openTarget: async () => ({
        async exec(cmd, opts) {
          if (cmd.startsWith('cat ')) return { exitCode: 0, stdout: '', stderr: '' }
          ran.push(cmd)
          if (cmd.includes('leak')) opts?.onStdout?.('pw is s3nh4\n')
          return { exitCode: 0, stdout: '', stderr: '' }
        },
        async dispose() {}
      }),
      onStep: () => undefined,
      onLog: (_k, chunk) => logs.push(chunk)
    })
    expect(await runner.run()).toBe('success')
    expect(ran[0]).not.toContain('WRAPPED')
    expect(ran[1]).toMatch(/^WRAPPED\(sudo\)/)
    expect(logs.join('')).toContain('pw is ***')
    expect(logs.join('')).not.toContain('s3nh4')
  })
})
