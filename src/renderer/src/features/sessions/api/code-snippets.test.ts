import { emptyApiRequestDefinition } from '@shared/types'
import { describe, expect, it } from 'vitest'
import { codeSnippet } from './code-snippets'

describe('codeSnippet', () => {
  const def = {
    ...emptyApiRequestDefinition(),
    queryParams: [{ key: 'status', value: 'pendente', enabled: true }],
    body: { type: 'json' as const, text: '{"a":1}' },
    auth: { type: 'bearer' as const, token: 'super-secret' }
  }
  it('never prints the real token', () => {
    for (const lang of ['curl', 'fetch', 'python'] as const) {
      expect(codeSnippet(lang, 'POST', 'https://x.test/pedidos', def)).not.toContain('super-secret')
    }
  })
  it('builds curl with query, headers and body', () => {
    const out = codeSnippet('curl', 'POST', 'https://x.test/pedidos', def)
    expect(out).toContain("curl -X POST 'https://x.test/pedidos?status=pendente'")
    expect(out).toContain('-H "Authorization: Bearer $API_TOKEN"')
    expect(out).toContain(`--data-raw '{"a":1}'`)
  })
  it('reads the token from the environment in fetch and python', () => {
    expect(codeSnippet('fetch', 'POST', 'https://x.test', def)).toContain(
      '${process.env.API_TOKEN}'
    )
    expect(codeSnippet('python', 'POST', 'https://x.test', def)).toContain(
      "os.environ['API_TOKEN']"
    )
  })
})
