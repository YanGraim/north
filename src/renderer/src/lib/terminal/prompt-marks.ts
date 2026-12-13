import type { IDisposable, Terminal } from '@xterm/xterm'

/**
 * Shell prompts we recognize at the start of a line:
 * `root@host:~# `, `user@host:/srv$ `, `[user@host dir]$ `, `user@host dir % `,
 * `PS C:\Users\me> `.
 */
const PROMPT =
  /^(?:\[?[\w.-]+@[\w.-]+(?::[^\s#$%>]*)?(?:\s+[^\s#$%>]+)?\]?\s?[#$%>]|PS [A-Za-z]:\\[^>]*>)(?:\s|$)/

export function isPromptLine(text: string): boolean {
  return PROMPT.test(text)
}

/** Lines looked at again on every write, so a late redraw of the prompt is still caught. */
const RESCAN = 3

/**
 * Highlights each prompt line (a tinted band with a line above it), so the start of
 * every command stands out from the output before it. Off in full-screen apps (vim, top).
 */
export function attachPromptMarks(term: Terminal): IDisposable {
  const marked = new Set<number>()
  let scannedTo = 0

  const scan = (): void => {
    const buffer = term.buffer.active
    if (buffer.type === 'alternate') return
    const cursor = buffer.baseY + buffer.cursorY
    const from = Math.max(0, Math.min(scannedTo, cursor) - RESCAN, cursor - 500)
    for (let line = from; line <= cursor; line++) {
      if (marked.has(line)) continue
      const text = buffer.getLine(line)?.translateToString(true) ?? ''
      if (!isPromptLine(text)) continue
      const marker = term.registerMarker(line - cursor)
      if (!marker) continue
      marked.add(line)
      marker.onDispose(() => marked.delete(line))
      const decoration = term.registerDecoration({ marker, width: term.cols, layer: 'bottom' })
      decoration?.onRender((element) => {
        element.classList.add('north-prompt-line')
        element.style.width = '100%'
      })
    }
    scannedTo = cursor
  }

  const written = term.onWriteParsed(scan)
  const cleared = term.buffer.onBufferChange(() => {
    scannedTo = 0
  })
  return {
    dispose: () => {
      written.dispose()
      cleared.dispose()
    }
  }
}
