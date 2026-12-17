/** Runs the template shell scripts against local git repos (POSIX sh). */
import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { PIPELINE_TEMPLATES } from '@shared/lib/pipeline-templates'
import { expandPipelineExpressions, parsePipelineYaml } from '@shared/lib/pipeline-yaml'
import { expect, it } from 'vitest'

const sh = (cmd: string, env: Record<string, string> = {}) =>
  execFileSync('/bin/sh', ['-c', cmd], {
    env: {
      ...process.env,
      ...env,
      GIT_AUTHOR_NAME: 'T',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 'T',
      GIT_COMMITTER_EMAIL: 't@t'
    },
    encoding: 'utf8'
  })

function fixture() {
  const d = mkdtempSync(join(tmpdir(), 'tpl-'))
  for (const r of ['api', 'front']) {
    sh(
      `git init -q --bare ${d}/${r}.git && git clone -q ${d}/${r}.git ${d}/${r} 2>/dev/null; cd ${d}/${r} && git commit -q --allow-empty -m one && git push -q origin HEAD`
    )
  }
  return d
}

function runJob(
  yaml: string,
  jobId: string,
  env: Record<string, string>,
  ctx: Record<string, unknown>
) {
  const r = parsePipelineYaml(yaml)
  if (!r.ok) throw new Error(JSON.stringify(r.issues))
  const job = r.definition.jobs.find((j) => j.id === jobId)!
  const out: Record<string, string> = {}
  let log = ''
  for (const step of job.steps) {
    const allEnv = { ...r.definition.env, ...job.env, ...step.env, ...env }
    const c = { secrets: {}, env: allEnv, ...ctx } as never
    const e: Record<string, string> = {}
    for (const [k, v] of Object.entries(allEnv)) e[k] = env[k] ?? expandPipelineExpressions(v, c)
    const file = join(mkdtempSync(join(tmpdir(), 'o-')), 'out')
    log += sh(
      `set -e\nexport NORTH_OUTPUT=${file}\n: > "$NORTH_OUTPUT"\n${expandPipelineExpressions(step.run, c)}`,
      e
    )
    for (const l of sh(`cat ${file}`).split('\n')) {
      const m = l.match(/^(\w+)=(.*)$/)
      if (m) out[m[1]!] = m[2]!
    }
  }
  return { out, log }
}

it.skipIf(process.platform === 'win32')(
  'branch deploy tags both repos with increasing sequence and reuses',
  () => {
    const d = fixture()
    const env = {
      API_DIR: `${d}/api`,
      FRONT_DIR: `${d}/front`,
      TAG_PREFIX: 'release',
      TAG_YEARS: '4'
    }
    const sha = (r: string) => sh(`cd ${d}/${r} && git rev-parse HEAD`).trim()
    const ctx = () => ({ needs: { api: { sha: sha('api') }, front: { sha: sha('front') } } })
    const a = runJob(PIPELINE_TEMPLATES['branch-deploy'], 'tag', env, ctx())
    const mm = sh('date +%m').trim()
    expect(a.out.tag).toBe(`release-4-${mm}-001`)
    expect(runJob(PIPELINE_TEMPLATES['branch-deploy'], 'tag', env, ctx()).out.tag).toBe(
      `release-4-${mm}-001`
    )
    sh(`cd ${d}/front && git commit -q --allow-empty -m two && git push -q origin HEAD`)
    expect(runJob(PIPELINE_TEMPLATES['branch-deploy'], 'tag', env, ctx()).out.tag).toBe(
      `release-4-${mm}-002`
    )
    expect(sh(`git -C ${d}/api.git tag`).trim().split('\n')).toEqual([
      `release-4-${mm}-001`,
      `release-4-${mm}-002`
    ])

    // production read: suggests prod-<client>-<release number>
    const penv = { API_DIR: `${d}/api`, FRONT_DIR: `${d}/front` }
    const r1 = runJob(PIPELINE_TEMPLATES['promote-tag'], 'read', penv, {
      inputs: { client: 'acme' }
    })
    expect(r1.out.tag).toBe(`prod-acme-4-${mm}-002`)
    // another client already used 002 in prod -> suggest next free
    sh(
      `cd ${d}/api && git tag prod-other-4-${mm}-002 HEAD && git push -q origin prod-other-4-${mm}-002`
    )
    const r2 = runJob(PIPELINE_TEMPLATES['promote-tag'], 'read', penv, {
      inputs: { client: 'acme' }
    })
    expect(r2.out.tag).toBe(`prod-acme-4-${mm}-003`)
    // tag job creates in both repos; then read again reuses it
    runJob(
      PIPELINE_TEMPLATES['promote-tag'],
      'tag',
      { ...penv, TAG: r2.out.tag!, API_SHA: r2.out.api_sha!, FRONT_SHA: r2.out.front_sha! },
      {}
    )
    expect(sh(`git -C ${d}/front.git tag -l 'prod-*'`).trim()).toBe(`prod-acme-4-${mm}-003`)
    const r3 = runJob(PIPELINE_TEMPLATES['promote-tag'], 'read', penv, {
      inputs: { client: 'acme' }
    })
    expect(r3.out.tag).toBe(`prod-acme-4-${mm}-003`)
    sh(
      `cd ${d}/api && git commit -q --allow-empty -m x && git tag prod-zzz-4-${mm}-009 && git push -q origin prod-zzz-4-${mm}-009`
    )
    // a tag existing on another commit is refused
    expect(() =>
      runJob(
        PIPELINE_TEMPLATES['promote-tag'],
        'tag',
        {
          ...penv,
          TAG: `prod-zzz-4-${mm}-009`,
          API_SHA: r2.out.api_sha!,
          FRONT_SHA: r2.out.front_sha!
        },
        {}
      )
    ).toThrow()
  },
  30_000
)
