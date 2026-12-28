import type { ApiKeyValue } from '../types'
import { type InterpolateContext, interpolate } from './interpolate'

/**
 * Keeps the request URL and the Params table as two views of the same query, like Postman.
 *
 * While editing, the URL holds every enabled param and the table holds all rows. When stored
 * or sent, the URL keeps the enabled ones and `queryParams` only the rows that are not in it
 * (disabled), so nothing is appended twice — also by app versions that predate the sync.
 */

const VARIABLE = /(\{\{[^{}]*\}\})/

type UrlParts = { base: string; query: string | null; hash: string }

function splitUrl(url: string): UrlParts {
  const hashAt = url.indexOf('#')
  const hash = hashAt < 0 ? '' : url.slice(hashAt)
  const rest = hashAt < 0 ? url : url.slice(0, hashAt)
  const queryAt = rest.indexOf('?')
  if (queryAt < 0) return { base: rest, query: null, hash }
  return { base: rest.slice(0, queryAt), query: rest.slice(queryAt + 1), hash }
}

function decode(text: string): string {
  try {
    return decodeURIComponent(text.replaceAll('+', ' '))
  } catch {
    // Half-typed escapes such as `100%` stay as they are.
    return text
  }
}

/** Escapes only what would change the meaning of the query; `{{variables}}` stay readable. */
function encode(text: string, reserved: RegExp): string {
  return text
    .split(VARIABLE)
    .map((part, index) => (index % 2 === 1 ? part : part.replace(reserved, encodeURIComponent)))
    .join('')
}

const encodeKey = (text: string): string => encode(text, /[%&#+=\s]/g)
const encodeValue = (text: string): string => encode(text, /[%&#+\s]/g)

function parseSegment(segment: string): ApiKeyValue {
  const equalsAt = segment.indexOf('=')
  return {
    key: decode(equalsAt < 0 ? segment : segment.slice(0, equalsAt)),
    value: equalsAt < 0 ? '' : decode(segment.slice(equalsAt + 1)),
    enabled: true
  }
}

function belongsInUrl(row: ApiKeyValue): boolean {
  return row.enabled && row.key.trim().length > 0
}

function isBlank(row: ApiKeyValue): boolean {
  return row.key === '' && row.value === ''
}

function querySegments(url: string): Array<{ raw: string; param: ApiKeyValue }> {
  return (splitUrl(url).query ?? '')
    .split('&')
    .map((raw) => ({ raw, param: parseSegment(raw) }))
    .filter(({ param }) => belongsInUrl(param))
}

export function parseQueryParams(url: string): ApiKeyValue[] {
  return querySegments(url).map(({ param }) => param)
}

/** The URL was edited: refresh the enabled rows and keep the disabled ones where they were. */
export function syncParamsFromUrl(url: string, rows: readonly ApiKeyValue[]): ApiKeyValue[] {
  const fromUrl = parseQueryParams(url)
  const next: ApiKeyValue[] = []
  for (const row of rows) {
    if (belongsInUrl(row)) {
      const param = fromUrl.shift()
      if (param) next.push(param)
    } else if (!isBlank(row)) {
      next.push(row)
    }
  }
  return [...next, ...fromUrl]
}

/** The table was edited: rewrite the query, leaving the text of untouched params as typed. */
export function syncUrlFromParams(url: string, rows: readonly ApiKeyValue[]): string {
  const { base, hash } = splitUrl(url)
  const current = querySegments(url)
  const segments = rows.filter(belongsInUrl).map((row) => {
    const at = current.findIndex(({ param }) => param.key === row.key && param.value === row.value)
    if (at >= 0) return current.splice(at, 1)[0].raw
    return `${encodeKey(row.key)}=${encodeValue(row.value)}`
  })
  return `${base}${segments.length > 0 ? `?${segments.join('&')}` : ''}${hash}`
}

/** Stored request → editor: URL with every enabled param, table with every row. */
export function toEditableQuery(
  url: string,
  stored: readonly ApiKeyValue[]
): { url: string; queryParams: ApiKeyValue[] } {
  const queryParams = [...parseQueryParams(url), ...stored.filter((row) => !isBlank(row))]
  // Requests saved before the sync keep enabled params only in the table.
  const needsRewrite = stored.some(belongsInUrl)
  return { url: needsRewrite ? syncUrlFromParams(url, queryParams) : url, queryParams }
}

/** Editor → stored/sent: only the rows the URL does not carry. */
export function toStoredParams(rows: readonly ApiKeyValue[]): ApiKeyValue[] {
  return rows.filter((row) => !belongsInUrl(row) && !isBlank(row))
}

/** Escapes a variable placed in a query, leaving values that are already escaped alone. */
function escapeVariable(value: string): string {
  return value.replace(/[&#+\s]|%(?![0-9a-f]{2})/gi, encodeURIComponent)
}

/**
 * Interpolates a URL. Variables inside `key=value` are escaped so a token with `&`, `#` or `+`
 * stays one value; a variable that is the whole segment (`?{{query}}`) is inserted as is.
 */
export function interpolateUrl(url: string, variables: InterpolateContext): string {
  const { base, query, hash } = splitUrl(url)
  const start = interpolate(base, variables)
  const end = interpolate(hash, variables)
  if (query === null) return `${start}${end}`
  const escaped = Object.fromEntries(
    Object.entries(variables).map(([key, value]) => [key, escapeVariable(value)])
  )
  const segments = query
    .split('&')
    .map((segment) => interpolate(segment, segment.includes('=') ? escaped : variables))
  return `${start}?${segments.join('&')}${end}`
}
