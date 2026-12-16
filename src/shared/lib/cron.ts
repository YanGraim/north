/**
 * Minimal 5-field cron (minute hour day-of-month month day-of-week), local time.
 * Supports `*`, `n`, `a-b`, lists with `,` and steps with `/`.
 */
export type CronSpec = { fields: Set<number>[]; domStar: boolean; dowStar: boolean }

const RANGES: Array<[number, number]> = [
  [0, 59],
  [0, 23],
  [1, 31],
  [1, 12],
  [0, 7]
]

function parseField(text: string, [min, max]: [number, number]): Set<number> | null {
  const out = new Set<number>()
  for (const part of text.split(',')) {
    const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/)
    if (!m) return null
    const [, base = '', stepText] = m
    const step = stepText ? Number(stepText) : 1
    if (step < 1) return null
    let lo = min
    let hi = max
    if (base !== '*') {
      const [a, b] = base.split('-').map(Number)
      lo = a ?? min
      hi = b ?? (stepText ? max : lo)
    }
    if (lo < min || hi > max || lo > hi) return null
    for (let v = lo; v <= hi; v += step) out.add(v)
  }
  return out
}

export function parseCron(expr: string): CronSpec | null {
  const parts = expr.trim().split(/\s+/)
  if (parts.length !== 5) return null
  const fields: Set<number>[] = []
  for (const [i, part] of parts.entries()) {
    const range = RANGES[i]
    if (!range) return null
    const set = parseField(part, range)
    if (!set) return null
    fields.push(set)
  }
  const dow = fields[4]
  if (dow?.has(7)) dow.add(0)
  return { fields, domStar: parts[2] === '*', dowStar: parts[4] === '*' }
}

/** True when `date` (to the minute) matches the spec. Vixie semantics for dom/dow. */
export function cronMatches(spec: CronSpec, date: Date): boolean {
  const [min, hour, dom, month, dow] = spec.fields
  if (!min || !hour || !dom || !month || !dow) return false
  if (!min.has(date.getMinutes()) || !hour.has(date.getHours())) return false
  if (!month.has(date.getMonth() + 1)) return false
  const domOk = dom.has(date.getDate())
  const dowOk = dow.has(date.getDay())
  if (spec.domStar || spec.dowStar) return domOk && dowOk
  return domOk || dowOk
}
