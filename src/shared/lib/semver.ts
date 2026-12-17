/**
 * Semver comparison (`x.y.z` with an optional `-pre.N`). True only when
 * remote > current. A prerelease comes before its release:
 * 0.1.65 < 0.1.66-beta.1 < 0.1.66-beta.2 < 0.1.66.
 */
export function isNewerVersion(remote: string, current: string): boolean {
  return compareVersions(remote, current) > 0
}

export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a)
  const y = parseVersion(b)
  for (let i = 0; i < 3; i++) {
    const d = (x.core[i] ?? 0) - (y.core[i] ?? 0)
    if (d !== 0) return Math.sign(d)
  }
  if (x.pre.length === 0) return y.pre.length === 0 ? 0 : 1
  if (y.pre.length === 0) return -1
  const length = Math.max(x.pre.length, y.pre.length)
  for (let i = 0; i < length; i++) {
    const p = x.pre[i]
    const q = y.pre[i]
    if (p === undefined) return -1
    if (q === undefined) return 1
    if (p === q) continue
    const pn = /^\d+$/.test(p)
    const qn = /^\d+$/.test(q)
    if (pn && qn) return Math.sign(Number(p) - Number(q))
    if (pn) return -1
    if (qn) return 1
    return p < q ? -1 : 1
  }
  return 0
}

/** `-beta.1` → true. */
export function isPrerelease(version: string): boolean {
  return parseVersion(version).pre.length > 0
}

function parseVersion(value: string): { core: number[]; pre: string[] } {
  const [main = '', ...rest] = value.trim().replace(/^v/i, '').split('+')[0]?.split('-') ?? []
  const core = main.split('.').map((part) => {
    const n = Number.parseInt(part, 10)
    return Number.isFinite(n) ? n : 0
  })
  const pre = rest.join('-')
  return { core, pre: pre ? pre.split('.') : [] }
}
