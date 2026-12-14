import type { ApiHttpMethod, ApiRequestDefinition } from '@shared/types'

export type CodeLanguage = 'curl' | 'fetch' | 'python'

type Prepared = { url: string; headers: Array<[string, string]>; body: string | null }

/**
 * Turns a request into plain parts. Credentials never appear in the code: they become
 * environment variables ($API_TOKEN, $API_USER/$API_PASSWORD, $API_KEY).
 */
function prepare(method: ApiHttpMethod, url: string, def: ApiRequestDefinition): Prepared {
  const query = def.queryParams.filter((q) => q.enabled !== false && q.key)
  const headers: Array<[string, string]> = def.headers
    .filter((h) => h.enabled !== false && h.key)
    .map((h) => [h.key, h.value])
  const auth = def.auth
  if (auth?.type === 'bearer') headers.push(['Authorization', 'Bearer $API_TOKEN'])
  if (auth?.type === 'basic')
    headers.push(['Authorization', 'Basic $(printf %s "$API_USER:$API_PASSWORD" | base64)'])
  if (auth?.type === 'apiKey' && auth.in === 'header') headers.push([auth.key, '$API_KEY'])
  if (auth?.type === 'apiKey' && auth.in === 'query')
    query.push({ key: auth.key, value: '$API_KEY', enabled: true })
  let full = url
  if (query.length > 0) {
    const qs = query.map((q) => `${encodeURIComponent(q.key)}=${q.value}`).join('&')
    full += (url.includes('?') ? '&' : '?') + qs
  }
  let body: string | null = null
  const b = def.body
  if (method !== 'GET' && method !== 'HEAD') {
    if (b.type === 'json' || b.type === 'text') body = b.text
    if (b.type === 'form-urlencoded')
      body = b.fields
        .filter((f) => f.enabled !== false && f.key)
        .map((f) => `${encodeURIComponent(f.key)}=${encodeURIComponent(f.value)}`)
        .join('&')
    if (b.type === 'json' && !headers.some(([k]) => k.toLowerCase() === 'content-type'))
      headers.push(['Content-Type', 'application/json'])
    if (b.type === 'form-urlencoded' && !headers.some(([k]) => k.toLowerCase() === 'content-type'))
      headers.push(['Content-Type', 'application/x-www-form-urlencoded'])
  }
  return { url: full, headers, body }
}

const sq = (v: string): string => `'${v.replaceAll("'", "'\\''")}'`
// Values with $VARS stay in double quotes so the shell expands them.
const shellValue = (v: string): string =>
  v.includes('$') ? `"${v.replaceAll('"', '\\"')}"` : sq(v)

export function codeSnippet(
  language: CodeLanguage,
  method: ApiHttpMethod,
  url: string,
  def: ApiRequestDefinition
): string {
  const p = prepare(method, url, def)
  if (language === 'curl') {
    const lines = [`curl -X ${method} ${shellValue(p.url)}`]
    for (const [k, v] of p.headers) lines.push(`  -H ${shellValue(`${k}: ${v}`)}`)
    if (p.body != null) lines.push(`  --data-raw ${sq(p.body)}`)
    return lines.join(' \\\n')
  }
  const env = (v: string, lang: CodeLanguage): string =>
    v
      .replace(
        /\$\(printf[^)]*\)/,
        lang === 'fetch'
          ? '${btoa(`${process.env.API_USER}:${process.env.API_PASSWORD}`)}'
          : "{base64.b64encode(f\"{os.environ['API_USER']}:{os.environ['API_PASSWORD']}\".encode()).decode()}"
      )
      .replace(/\$(API_[A-Z]+)/g, lang === 'fetch' ? '${process.env.$1}' : "{os.environ['$1']}")
  if (language === 'fetch') {
    const tpl = (v: string): string =>
      v.includes('$') ? `\`${env(v, 'fetch')}\`` : JSON.stringify(v)
    const headers = p.headers.map(([k, v]) => `    ${JSON.stringify(k)}: ${tpl(v)}`).join(',\n')
    const parts = [`  method: '${method}'`]
    if (headers) parts.push(`  headers: {\n${headers}\n  }`)
    if (p.body != null) parts.push(`  body: ${JSON.stringify(p.body)}`)
    return `const response = await fetch(${tpl(p.url)}, {\n${parts.join(',\n')}\n})\nconsole.log(response.status, await response.text())`
  }
  const py = (v: string): string =>
    v.includes('$') ? `f${JSON.stringify(env(v, 'python'))}` : JSON.stringify(v)
  const needsB64 = p.headers.some(([, v]) => v.includes('printf'))
  const imports = ['import os', 'import requests', ...(needsB64 ? ['import base64'] : [])]
  const headers = p.headers.map(([k, v]) => `    ${JSON.stringify(k)}: ${py(v)},`).join('\n')
  const args = [`    ${JSON.stringify(method)}`, `    ${py(p.url)}`]
  if (headers) args.push(`    headers={\n${headers}\n    }`)
  if (p.body != null) args.push(`    data=${JSON.stringify(p.body)}`)
  return `${imports.join('\n')}\n\nresponse = requests.request(\n${args.join(',\n')},\n)\nprint(response.status_code, response.text)`
}
