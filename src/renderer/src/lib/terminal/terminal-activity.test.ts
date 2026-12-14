import { describe, expect, it } from 'vitest'
import { lastLines, recordTerminalOutput, terminalActivity } from './terminal-activity'

describe('terminal activity', () => {
  it('keeps the plain-text tail without escapes', () => {
    const enc = new TextEncoder()
    recordTerminalOutput('s1', enc.encode('\u001b[32mdone\u001b[0m\r\n'))
    recordTerminalOutput('s1', enc.encode('Apply these edits? (y/n) '))
    const a = terminalActivity('s1')
    expect(a?.tail).toBe('done\nApply these edits? (y/n) ')
    expect(lastLines(a?.tail ?? '', 1)).toEqual(['Apply these edits? (y/n)'])
  })
  it('is null for unknown sessions', () => {
    expect(terminalActivity('nope')).toBeNull()
    expect(terminalActivity(undefined)).toBeNull()
  })
})
