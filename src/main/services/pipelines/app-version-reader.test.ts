import { execFileSync } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { appVersionCommand, parseAppVersion } from './app-version-reader'

const sh = (cmd: string) =>
  execFileSync('/bin/sh', ['-c', cmd], {
    encoding: 'utf8',
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: 'T',
      GIT_AUTHOR_EMAIL: 't@t',
      GIT_COMMITTER_NAME: 'T',
      GIT_COMMITTER_EMAIL: 't@t'
    }
  })

describe('app version reader', () => {
  it('parses the reading and errors', () => {
    expect(parseAppVersion('sha=abc1234\ntag=prod-acme-4-12-007\nbranch=\n')).toEqual({
      ref: 'prod-acme-4-12-007',
      sha: 'abc1234',
      branch: null,
      error: null
    })
    expect(parseAppVersion('error=not a git checkout\n').error).toBe('not a git checkout')
    expect(parseAppVersion('garbage').error).toBe('unexpected output')
  })

  it('keeps ~ expandable and quotes the rest', () => {
    expect(appVersionCommand('~/my app')).toContain("cd ~/'my app'")
    expect(appVersionCommand("/srv/a'b")).toContain(`cd '/srv/a'\\''b'`)
  })

  it.skipIf(process.platform === 'win32')(
    'reads tag, commit and branch from a real checkout',
    () => {
      const dir = mkdtempSync(join(tmpdir(), 'ver-'))
      sh(`cd ${dir} && git init -q -b develop && git commit -q --allow-empty -m one`)
      expect(parseAppVersion(sh(appVersionCommand(dir)))).toMatchObject({
        ref: null,
        branch: 'develop',
        error: null
      })
      sh(`cd ${dir} && git tag release-4-12-007 && git checkout -q release-4-12-007`)
      const tagged = parseAppVersion(sh(appVersionCommand(dir)))
      expect(tagged).toMatchObject({ ref: 'release-4-12-007', branch: null, error: null })
      expect(tagged.sha).toMatch(/^[0-9a-f]{7,}$/)
      expect(parseAppVersion(sh(appVersionCommand(join(dir, 'nope')))).error).toBe(
        'folder not found'
      )
      expect(parseAppVersion(sh(appVersionCommand(tmpdir()))).error).toBe('not a git checkout')
    }
  )
})
