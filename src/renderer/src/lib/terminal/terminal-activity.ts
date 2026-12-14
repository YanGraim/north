/**
 * Last output time and the tail of what each terminal printed, kept outside React so the hot
 * output path stays cheap. Read by the agent cards to tell "running" from "waiting for you".
 */
type Activity = { at: number; tail: string }

const activity = new Map<string, Activity>()
const decoder = new TextDecoder()
const TAIL_CHARS = 1200
// CSI / OSC sequences and other escapes, plus carriage returns that redraw a line.
const ESC = String.fromCharCode(27)
const BEL = String.fromCharCode(7)
const ESCAPES = new RegExp(
  `${ESC}\\[[0-?]*[ -/]*[@-~]|${ESC}\\][^${BEL}${ESC}]*(?:${BEL}|${ESC}\\\\)|${ESC}[@-_]|\\r`,
  'g'
)

export function recordTerminalOutput(sessionId: string, bytes: Uint8Array): void {
  const text = decoder.decode(bytes, { stream: true }).replace(ESCAPES, '')
  const previous = activity.get(sessionId)?.tail ?? ''
  activity.set(sessionId, { at: Date.now(), tail: (previous + text).slice(-TAIL_CHARS) })
}

export function terminalActivity(sessionId: string | undefined): Activity | null {
  return sessionId ? (activity.get(sessionId) ?? null) : null
}

/** The last non-empty lines a terminal printed (what an agent is asking, when it stops). */
export function lastLines(tail: string, count: number): string[] {
  return tail
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0)
    .slice(-count)
}

export function clearTerminalActivity(sessionId: string): void {
  activity.delete(sessionId)
}
