import { isMap, isScalar, isSeq, LineCounter, type Node, parseDocument, type YAMLMap } from 'yaml'
import type {
  PipelineCondition,
  PipelineDefinition,
  PipelineInputDef,
  PipelineIssue,
  PipelineIssueCode,
  PipelineJobDef,
  PipelineParseResult,
  PipelinePoll,
  PipelineStepDef
} from '../types/pipeline'
import { parseCron } from './cron'

const KEY = /^[A-Za-z_][A-Za-z0-9_-]*$/
const SECRET_REF = /\$\{\{\s*secrets\.([A-Za-z_][A-Za-z0-9_-]*)\s*\}\}/g

export const PIPELINE_EXAMPLE = `name: Deploy
on:
  manual: true
  # schedule:
  #   - cron: "0 3 * * 1-5"
env:
  APP_DIR: /opt/app
jobs:
  build:
    runs-on: my-server
    steps:
      - name: Update code
        run: cd $APP_DIR && git pull
      - name: Build
        run: cd $APP_DIR && npm ci && npm run build
  deploy:
    needs: build
    runs-on: [my-server]
    steps:
      - name: Restart
        run: sudo systemctl restart app
`

/** English fallback; the renderer translates by `code` (pipelines.issues.*). */
const ISSUE_TEXT: Record<PipelineIssueCode, string> = {
  syntax: '{{value}}',
  root: 'expected name, on and jobs',
  itemText: 'each item must be text',
  textOrList: 'expected text or a list',
  envMap: 'expected a map of NAME: value',
  envName: 'invalid name "{{value}}"',
  value: 'expected a value',
  condition: 'use success(), failure() or always()',
  positive: 'expected a positive number',
  triggerForm: '"{{value}}" needs its own settings (use the map form)',
  triggers: 'expected manual, schedule or poll',
  unknownTrigger: 'unknown trigger "{{value}}"',
  scheduleList: 'expected a list of - cron: "..."',
  cron: 'invalid cron "{{value}}"',
  poll: 'expected runs-on, path and branch',
  required: 'required',
  step: 'expected name and run',
  unknownKey: 'unknown key "{{value}}"',
  job: 'expected runs-on and steps',
  steps: 'steps must be a non-empty list',
  jobs: 'at least one job is required',
  jobId: 'invalid job id "{{value}}"',
  unknownJob: 'unknown job "{{value}}"',
  cycle: 'there is a cycle between jobs',
  input: 'expected description, options, default or required',
  unknownInput: 'unknown input "{{value}}"',
  needsRef: '"{{value}}" must be listed in needs',
  approvalEdit: 'edit needs a name',
  auth: 'auth accepts sudo and git, not "{{value}}"',
  pattern: 'invalid regular expression'
}

class Collector {
  readonly issues: PipelineIssue[] = []
  constructor(private readonly lines: LineCounter) {}
  add(path: string, code: PipelineIssueCode, node?: Node | null, value?: string): void {
    const offset = node?.range?.[0]
    const text = ISSUE_TEXT[code].replace('{{value}}', value ?? '')
    this.issues.push({
      message: `${path}: ${text}`,
      path,
      code,
      value: value ?? null,
      line: offset == null ? null : this.lines.linePos(offset).line
    })
  }
}

function scalarText(node: unknown): string | null {
  if (!isScalar(node)) return null
  const v = node.value
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return null
}

function stringList(node: unknown, c: Collector, what: string): string[] {
  if (node == null) return []
  const single = scalarText(node)
  if (single != null) return [single]
  if (isSeq(node)) {
    const out: string[] = []
    for (const item of node.items) {
      const t = scalarText(item)
      if (t == null) c.add(what, 'itemText', item as Node)
      else out.push(t)
    }
    return out
  }
  c.add(what, 'textOrList', node as Node)
  return []
}

function envMap(node: unknown, c: Collector): Record<string, string> {
  const out: Record<string, string> = {}
  if (node == null) return out
  if (!isMap(node)) {
    c.add('env', 'envMap', node as Node)
    return out
  }
  for (const pair of node.items) {
    const k = scalarText(pair.key)
    const v = scalarText(pair.value)
    if (!k || !KEY.test(k)) c.add('env', 'envName', pair.key as Node, k ?? '')
    else if (v == null) c.add(`env.${k}`, 'value', (pair.value ?? pair.key) as Node)
    else out[k] = v
  }
  return out
}

function condition(node: unknown, c: Collector): PipelineCondition {
  const t = scalarText(node)
  if (t == null) return 'success'
  const m = t.trim().match(/^(success|failure|always)\(\)$/)
  if (!m) {
    c.add('if', 'condition', node as Node)
    return 'success'
  }
  return m[1] as PipelineCondition
}

function minutes(node: unknown, c: Collector, what: string): number | null {
  if (node == null) return null
  const n = Number(scalarText(node))
  if (!Number.isFinite(n) || n <= 0) {
    c.add(what, 'positive', node as Node)
    return null
  }
  return n
}

function get(map: YAMLMap, key: string): unknown {
  return map.get(key, true)
}

function parseTriggers(
  node: unknown,
  c: Collector
): { schedule: string[]; poll: PipelinePoll | null } {
  const out = { schedule: [] as string[], poll: null as PipelinePoll | null }
  if (node == null) return out
  const single = scalarText(node)
  if (single != null || isSeq(node)) {
    for (const t of stringList(node, c, 'on')) {
      if (t !== 'manual') c.add('on', 'triggerForm', node as Node, t)
    }
    return out
  }
  if (!isMap(node)) {
    c.add('on', 'triggers', node as Node)
    return out
  }
  for (const pair of node.items) {
    const k = scalarText(pair.key)
    if (k !== 'manual' && k !== 'schedule' && k !== 'poll') {
      c.add('on', 'unknownTrigger', pair.key as Node, k ?? '')
    }
  }
  const schedule = get(node, 'schedule')
  if (schedule != null) {
    if (!isSeq(schedule)) c.add('on.schedule', 'scheduleList', schedule as Node)
    else
      for (const item of schedule.items) {
        const cron = isMap(item) ? get(item, 'cron') : null
        const expr = scalarText(cron)
        if (expr == null) c.add('on.schedule', 'scheduleList', item as Node)
        else if (!parseCron(expr)) c.add('on.schedule', 'cron', cron as Node, expr)
        else out.schedule.push(expr)
      }
  }
  const poll = get(node, 'poll')
  if (poll != null) {
    if (!isMap(poll)) c.add('on.poll', 'poll', poll as Node)
    else {
      const runsOn = scalarText(get(poll, 'runs-on'))
      const path = scalarText(get(poll, 'path'))
      const branch = scalarText(get(poll, 'branch')) ?? 'main'
      const interval = minutes(get(poll, 'interval-minutes'), c, 'on.poll.interval-minutes') ?? 5
      if (!runsOn) c.add('on.poll.runs-on', 'required', poll as Node)
      if (!path) c.add('on.poll.path', 'required', poll as Node)
      if (runsOn && path)
        out.poll = { runsOn, path, branch, intervalMinutes: Math.max(1, Math.round(interval)) }
    }
  }
  return out
}

function parseStep(
  node: unknown,
  index: number,
  jobId: string,
  c: Collector
): PipelineStepDef | null {
  if (!isMap(node)) {
    c.add(`jobs.${jobId}.steps[${index}]`, 'step', node as Node)
    return null
  }
  const run = scalarText(get(node, 'run'))
  if (!run?.trim()) {
    c.add(`jobs.${jobId}.steps[${index}].run`, 'required', node)
    return null
  }
  for (const pair of node.items) {
    const k = scalarText(pair.key)
    if (
      !['name', 'run', 'env', 'if', 'timeout-minutes', 'continue-on-error', 'auth'].includes(
        k ?? ''
      )
    ) {
      c.add(`jobs.${jobId}.steps[${index}]`, 'unknownKey', pair.key as Node, k ?? '')
    }
  }
  const coe = get(node, 'continue-on-error')
  return {
    name: scalarText(get(node, 'name')) ?? run.trim().split('\n')[0]?.slice(0, 60) ?? 'step',
    run,
    env: envMap(get(node, 'env'), c),
    if: condition(get(node, 'if'), c),
    timeoutMinutes: minutes(get(node, 'timeout-minutes'), c, 'timeout-minutes'),
    continueOnError: scalarText(coe) === 'true',
    auth: authList(get(node, 'auth'), `jobs.${jobId}.steps[${index}].auth`, c)
  }
}

/** `auth: sudo`, `auth: [sudo, git]`. */
function authList(node: unknown, path: string, c: Collector): Array<'sudo' | 'git'> {
  if (node == null) return []
  const items = isSeq(node) ? node.items : [node]
  const out: Array<'sudo' | 'git'> = []
  for (const item of items) {
    const v = scalarText(item)
    if (v === 'sudo' || v === 'git') {
      if (!out.includes(v)) out.push(v)
    } else c.add(path, 'auth', item as Node, v ?? '')
  }
  return out
}

function parseJob(
  id: string,
  node: unknown,
  c: Collector,
  needsNodes: Map<string, Node | null>
): PipelineJobDef | null {
  if (!isMap(node)) {
    c.add(`jobs.${id}`, 'job', node as Node)
    return null
  }
  const runsOn = stringList(get(node, 'runs-on'), c, `jobs.${id}.runs-on`)
  if (runsOn.length === 0) c.add(`jobs.${id}.runs-on`, 'required', node)
  const stepsNode = get(node, 'steps')
  const steps: PipelineStepDef[] = []
  if (!isSeq(stepsNode) || stepsNode.items.length === 0) {
    c.add(`jobs.${id}.steps`, 'steps', (stepsNode ?? node) as Node)
  } else {
    stepsNode.items.forEach((item, i) => {
      const step = parseStep(item, i, id, c)
      if (step) steps.push(step)
    })
  }
  if (runsOn.length === 0 || steps.length === 0) return null
  needsNodes.set(id, (get(node, 'needs') as Node | undefined) ?? null)
  return {
    id,
    name: scalarText(get(node, 'name')) ?? id,
    runsOn,
    needs: stringList(get(node, 'needs'), c, `jobs.${id}.needs`),
    env: envMap(get(node, 'env'), c),
    if: condition(get(node, 'if'), c),
    timeoutMinutes: minutes(get(node, 'timeout-minutes'), c, 'timeout-minutes'),
    approval: approvalDef(get(node, 'approval'), id, c),
    steps
  }
}

function approvalDef(node: unknown, jobId: string, c: Collector): PipelineJobDef['approval'] {
  if (node == null) return null
  if (isMap(node)) {
    const editNode = get(node, 'edit')
    let edit: NonNullable<PipelineJobDef['approval']>['edit'] = null
    if (editNode != null) {
      const name = isMap(editNode) ? scalarText(get(editNode, 'name')) : null
      if (!isMap(editNode) || !name || !KEY.test(name)) {
        c.add(`jobs.${jobId}.approval.edit`, 'approvalEdit', editNode as Node)
      } else {
        const pattern = scalarText(get(editNode, 'pattern'))
        if (pattern) {
          try {
            new RegExp(pattern)
          } catch {
            c.add(
              `jobs.${jobId}.approval.edit.pattern`,
              'pattern',
              get(editNode, 'pattern') as Node
            )
          }
        }
        edit = {
          name,
          label: scalarText(get(editNode, 'label')) ?? name,
          value: scalarText(get(editNode, 'value')) ?? '',
          pattern: pattern ?? null
        }
      }
    }
    return { message: scalarText(get(node, 'message')) ?? '', edit }
  }
  const t = scalarText(node)
  if (t === 'false') return null
  return { message: t === 'true' || t == null ? '' : t, edit: null }
}

function parseInputs(node: unknown, c: Collector): PipelineInputDef[] {
  const out: PipelineInputDef[] = []
  if (node == null) return out
  if (!isMap(node)) {
    c.add('inputs', 'input', node as Node)
    return out
  }
  for (const pair of node.items) {
    const id = scalarText(pair.key)
    if (!id || !KEY.test(id)) {
      c.add('inputs', 'envName', pair.key as Node, id ?? '')
      continue
    }
    const v = pair.value
    if (v != null && !isMap(v)) {
      c.add(`inputs.${id}`, 'input', v as Node)
      continue
    }
    const options = v ? stringList(get(v, 'options'), c, `inputs.${id}.options`) : []
    const def = v ? scalarText(get(v, 'default')) : null
    out.push({
      id,
      description: (v && scalarText(get(v, 'description'))) || id,
      options,
      default: def,
      required: v ? scalarText(get(v, 'required')) !== 'false' : true
    })
  }
  return out
}

/** Throws nothing: returns issues with 1-based line numbers when it can. */
export function parsePipelineYaml(text: string): PipelineParseResult {
  const lines = new LineCounter()
  const doc = parseDocument(text, { lineCounter: lines, prettyErrors: false })
  const c = new Collector(lines)
  for (const err of doc.errors) {
    const text = err.message.split('\n')[0] ?? err.message
    c.issues.push({
      message: text,
      path: '',
      code: 'syntax',
      value: text,
      line: err.linePos?.[0]?.line ?? null
    })
  }
  if (c.issues.length > 0) return { ok: false, issues: c.issues }
  const root = doc.contents
  if (!isMap(root))
    return {
      ok: false,
      issues: [{ message: ISSUE_TEXT.root, path: '', code: 'root', value: null, line: 1 }]
    }

  const name = scalarText(get(root, 'name'))?.trim()
  if (!name) c.add('name', 'required', root)
  const triggers = parseTriggers(get(root, 'on'), c)
  const env = envMap(get(root, 'env'), c)
  const inputs = parseInputs(get(root, 'inputs'), c)

  const jobsNode = get(root, 'jobs')
  const jobs: PipelineJobDef[] = []
  const needsNodes = new Map<string, Node | null>()
  if (!isMap(jobsNode) || jobsNode.items.length === 0) {
    c.add('jobs', 'jobs', (jobsNode ?? root) as Node)
  } else {
    for (const pair of jobsNode.items) {
      const id = scalarText(pair.key)
      if (!id || !KEY.test(id)) {
        c.add('jobs', 'jobId', pair.key as Node, id ?? '')
        continue
      }
      const job = parseJob(id, pair.value, c, needsNodes)
      if (job) jobs.push(job)
    }
  }

  const ids = new Set(jobs.map((j) => j.id))
  for (const job of jobs) {
    for (const need of job.needs) {
      if (!ids.has(need))
        c.add(
          `jobs.${job.id}.needs`,
          'unknownJob',
          needsNodes.get(job.id) ?? (jobsNode as Node),
          need
        )
    }
  }
  const inputIds = new Set(inputs.map((i) => i.id))
  for (const m of text.matchAll(/\$\{\{\s*inputs\.([A-Za-z_][A-Za-z0-9_-]*)\s*\}\}/g)) {
    if (m[1] && !inputIds.has(m[1])) c.add('inputs', 'unknownInput', root, m[1])
  }
  for (const job of jobs) {
    const raw = JSON.stringify(job)
    for (const m of raw.matchAll(/\$\{\{\s*needs\.([A-Za-z_][A-Za-z0-9_-]*)\./g)) {
      if (m[1] && !job.needs.includes(m[1]))
        c.add(`jobs.${job.id}`, 'needsRef', needsNodes.get(job.id) ?? (jobsNode as Node), m[1])
    }
  }
  if (c.issues.length === 0 && jobLayers(jobs) == null) {
    c.add('jobs', 'cycle', jobsNode as Node)
  }

  if (c.issues.length > 0 || !name) return { ok: false, issues: c.issues }
  const secrets = new Set<string>()
  for (const m of text.matchAll(SECRET_REF)) if (m[1]) secrets.add(m[1])
  const definition: PipelineDefinition = {
    name,
    inputs,
    env,
    schedule: triggers.schedule,
    poll: triggers.poll,
    jobs,
    secrets: [...secrets].sort()
  }
  return { ok: true, definition }
}

/** Groups jobs into layers that can run together; null on a cycle. */
export function jobLayers(jobs: Pick<PipelineJobDef, 'id' | 'needs'>[]): string[][] | null {
  const remaining = new Map(jobs.map((j) => [j.id, new Set(j.needs)]))
  const layers: string[][] = []
  while (remaining.size > 0) {
    const ready = [...remaining].filter(([, needs]) => needs.size === 0).map(([id]) => id)
    if (ready.length === 0) return null
    layers.push(ready)
    for (const id of ready) remaining.delete(id)
    for (const needs of remaining.values()) for (const id of ready) needs.delete(id)
  }
  return layers
}

export type ExpressionContext = {
  secrets: Record<string, string>
  env: Record<string, string>
  inputs?: Record<string, string>
  /** needs.<job>.outputs.<name> */
  needs?: Record<string, Record<string, string>>
  /** approval.<name>: the value the approver confirmed for this job */
  approval?: Record<string, string>
}

/** Replaces ${{ secrets|env|inputs.X }} and ${{ needs.J.outputs.X }}; unknown refs become empty. */
export function expandPipelineExpressions(text: string, ctx: ExpressionContext): string {
  return text.replace(
    /\$\{\{\s*(secrets|env|inputs|needs|approval)\.([A-Za-z_][A-Za-z0-9_-]*)(?:\.outputs\.([A-Za-z_][A-Za-z0-9_-]*))?\s*\}\}/g,
    (_m, scope: string, key: string, out: string | undefined) => {
      if (scope === 'needs') return out ? (ctx.needs?.[key]?.[out] ?? '') : ''
      if (scope === 'inputs') return ctx.inputs?.[key] ?? ''
      if (scope === 'approval') return ctx.approval?.[key] ?? ''
      return (scope === 'secrets' ? ctx.secrets : ctx.env)[key] ?? ''
    }
  )
}

/** Values for a run: given ones, else defaults; errors for missing required or bad options. */
export function resolvePipelineInputs(
  defs: PipelineInputDef[],
  given: Record<string, string>
): { values: Record<string, string>; missing: string[] } {
  const values: Record<string, string> = {}
  const missing: string[] = []
  for (const d of defs) {
    const v = (given[d.id] ?? d.default ?? '').trim()
    if ((d.required && !v) || (v && d.options.length > 0 && !d.options.includes(v))) {
      missing.push(d.id)
      continue
    }
    values[d.id] = v
  }
  return { values, missing }
}

/** The definition with `runs-on` expanded for these inputs (run time). */
export function withResolvedTargets(
  def: PipelineDefinition,
  inputs: Record<string, string>
): PipelineDefinition {
  return {
    ...def,
    jobs: def.jobs.map((j) => ({
      ...j,
      runsOn: j.runsOn.map((r) =>
        expandPipelineExpressions(r, { secrets: {}, env: def.env, inputs })
      )
    }))
  }
}

/** Replaces every secret value (and its lines) in log text with ***. */
export function maskSecrets(text: string, values: string[]): string {
  let out = text
  const parts = values
    .flatMap((v) => v.split(/\r?\n/))
    .map((v) => v.trim())
    .filter((v) => v.length >= 3)
    .sort((a, b) => b.length - a.length)
  for (const v of parts) out = out.split(v).join('***')
  return out
}
