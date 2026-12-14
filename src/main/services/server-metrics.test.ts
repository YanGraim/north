import { describe, expect, it } from 'vitest'
import { parseServerMetrics } from './server-metrics'

describe('parseServerMetrics', () => {
  it('reads df, meminfo and loadavg', () => {
    const out = `/dev/sda1 41152736 20576368 18463624 53% /
---
MemTotal:        8000000 kB
MemAvailable:    2000000 kB
---
0.42 0.30 0.25 1/300 4242
4
`
    const m = parseServerMetrics(out, '2026-12-14T10:00:00.000Z')
    expect(m.diskTotalBytes).toBe(41152736 * 1024)
    expect(m.diskUsedBytes).toBe(20576368 * 1024)
    expect(m.memTotalBytes).toBe(8000000 * 1024)
    expect(m.memUsedBytes).toBe(6000000 * 1024)
    expect(m.load1).toBe(0.42)
    expect(m.cpus).toBe(4)
  })
  it('gives nulls when a part is missing (e.g. macOS has no /proc)', () => {
    const m = parseServerMetrics('/dev/disk1 100 50 50 50% /\n---\n---\n', 'x')
    expect(m.diskUsedBytes).toBe(50 * 1024)
    expect(m.memTotalBytes).toBeNull()
    expect(m.load1).toBeNull()
  })
})
