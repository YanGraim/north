import type { ServerMetrics } from '@shared/types'

/** Read-only probe: disk of `/`, memory and load. Nothing here changes the server. */
export const SERVER_METRICS_COMMAND = [
  'LC_ALL=C df -Pk / 2>/dev/null | tail -n 1',
  'echo ---',
  'grep -E "^(MemTotal|MemAvailable):" /proc/meminfo 2>/dev/null',
  'echo ---',
  'cat /proc/loadavg 2>/dev/null',
  'nproc 2>/dev/null'
].join('; ')

/** NaN for missing text, so absent values become null instead of 0. */
const num = (v: string | undefined): number => (v && v.trim() !== '' ? Number(v) : Number.NaN)

export function parseServerMetrics(stdout: string, at: string): ServerMetrics {
  const [diskPart = '', memPart = '', loadPart = ''] = stdout.split(/^---$/m)
  const disk = diskPart.trim().split(/\s+/)
  const diskTotal = num(disk[1]) * 1024
  const diskUsed = num(disk[2]) * 1024
  const kb = (name: string): number =>
    num(memPart.match(new RegExp(`${name}:\\s+(\\d+)`))?.[1]) * 1024
  const memTotal = kb('MemTotal')
  const memAvailable = kb('MemAvailable')
  const loadLines = loadPart.trim().split('\n')
  const load1 = num(loadLines[0]?.split(/\s+/)[0])
  const cpus = num(loadLines[1])
  const ok = (n: number): number | null => (Number.isFinite(n) && n >= 0 ? n : null)
  return {
    measuredAt: at,
    diskTotalBytes: ok(diskTotal),
    diskUsedBytes: ok(diskUsed),
    memTotalBytes: ok(memTotal),
    memUsedBytes: ok(memTotal) != null && ok(memAvailable) != null ? memTotal - memAvailable : null,
    load1: ok(load1),
    cpus: ok(cpus)
  }
}
