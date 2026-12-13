const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** "há 12 min", "ontem", "3 days ago" in the UI language; a date after a month. */
export function relativeTime(iso: string, locale: string, now = Date.now()): string {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return '—'
  const diff = Math.max(0, now - time)
  if (diff >= 30 * DAY) {
    return new Date(time).toLocaleDateString(locale, {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit'
    })
  }
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
  if (diff < MINUTE) return format.format(0, 'second')
  if (diff < HOUR) return format.format(-Math.floor(diff / MINUTE), 'minute')
  if (diff < DAY) return format.format(-Math.floor(diff / HOUR), 'hour')
  return format.format(-Math.floor(diff / DAY), 'day')
}

/** Compact elapsed time: "26 min", "1h52", "3 d". */
export function elapsed(iso: string, now = Date.now()): string {
  const diff = Math.max(0, now - Date.parse(iso))
  if (Number.isNaN(diff)) return '—'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min`
  if (diff < DAY) {
    const minutes = Math.floor((diff % HOUR) / MINUTE)
    return `${Math.floor(diff / HOUR)}h${String(minutes).padStart(2, '0')}`
  }
  return `${Math.floor(diff / DAY)} d`
}
