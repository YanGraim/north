import { describe, expect, it } from 'vitest'
import { isPromptLine } from './prompt-marks'

describe('isPromptLine', () => {
  it.each([
    'root@logsync:~# ',
    'root@logsync:~# ls -la',
    'deploy@app-01:/srv/app$ git pull',
    '[deploy@app-01 app]$ ',
    'yan@mac north % npm test',
    'PS C:\\Users\\yan> dir'
  ])('recognizes %s', (line) => {
    expect(isPromptLine(line)).toBe(true)
  })

  it.each([
    'Welcome to Ubuntu 24.04.4 LTS',
    '  IPv4 address for eth0: 187.127.26.191',
    'Last login: Fri Dec 11 19:43:13 2026 from 177.72.44.56',
    'user@example.com sent you a message',
    ''
  ])('ignores %s', (line) => {
    expect(isPromptLine(line)).toBe(false)
  })
})
