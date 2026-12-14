export const MAX_LINE_BYTES = 64 * 1024
export const TRUNCATED_MARKER = ' …[truncated]'

/**
 * Turns a byte stream into lines: tolerant UTF-8 (split sequences joined, invalid bytes
 * become U+FFFD) and a hard cap per line so one huge line can't exhaust memory.
 */
export class LineSplitter {
  private readonly decoder = new TextDecoder('utf-8', { fatal: false })
  private pending = ''
  private dropping = false

  push(chunk: Uint8Array): string[] {
    return this.consume(this.decoder.decode(chunk, { stream: true }))
  }

  flush(): string[] {
    const lines = this.consume(this.decoder.decode())
    if (this.pending && !this.dropping) lines.push(this.pending)
    this.pending = ''
    this.dropping = false
    return lines
  }

  private consume(text: string): string[] {
    const lines: string[] = []
    let rest = text
    for (;;) {
      const newline = rest.indexOf('\n')
      if (newline < 0) break
      const piece = rest.slice(0, newline)
      rest = rest.slice(newline + 1)
      if (this.dropping) {
        this.dropping = false
        this.pending = ''
        continue
      }
      const line = (this.pending + piece).replace(/\r$/, '')
      this.pending = ''
      lines.push(
        line.length > MAX_LINE_BYTES ? line.slice(0, MAX_LINE_BYTES) + TRUNCATED_MARKER : line
      )
    }
    if (this.dropping) return lines
    this.pending += rest
    if (this.pending.length > MAX_LINE_BYTES) {
      lines.push(this.pending.slice(0, MAX_LINE_BYTES) + TRUNCATED_MARKER)
      this.pending = ''
      this.dropping = true
    }
    return lines
  }
}
