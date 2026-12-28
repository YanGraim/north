import { describe, expect, it } from 'vitest'
import type { ApiKeyValue } from '../types'
import {
  interpolateUrl,
  parseQueryParams,
  syncParamsFromUrl,
  syncUrlFromParams,
  toEditableQuery,
  toStoredParams
} from './url-query'

const on = (key: string, value = ''): ApiKeyValue => ({ key, value, enabled: true })
const off = (key: string, value = ''): ApiKeyValue => ({ key, value, enabled: false })

describe('parseQueryParams', () => {
  it('reads pairs, flags and variables, ignoring the fragment', () => {
    expect(parseQueryParams('{{baseUrl}}/x?a=1&wsdl&t={{token}}#top')).toEqual([
      on('a', '1'),
      on('wsdl'),
      on('t', '{{token}}')
    ])
  })

  it('decodes escapes and survives half-typed ones', () => {
    expect(parseQueryParams('/x?q=a%20b+c&p=100%')).toEqual([on('q', 'a b c'), on('p', '100%')])
    expect(parseQueryParams('/x?&=1&')).toEqual([])
  })
})

describe('syncParamsFromUrl', () => {
  it('keeps disabled rows in place while the URL changes', () => {
    expect(syncParamsFromUrl('/x?a=2&c=3', [on('a', '1'), off('b', '9')])).toEqual([
      on('a', '2'),
      off('b', '9'),
      on('c', '3')
    ])
  })

  it('drops enabled rows removed from the URL', () => {
    expect(syncParamsFromUrl('/x', [on('a', '1'), off('b'), on('')])).toEqual([off('b')])
  })
})

describe('syncUrlFromParams', () => {
  it('adds, edits and disables params', () => {
    expect(syncUrlFromParams('/x', [on('a', '1')])).toBe('/x?a=1')
    expect(syncUrlFromParams('/x?a=1#top', [on('a', '2'), on('b', '3')])).toBe('/x?a=2&b=3#top')
    expect(syncUrlFromParams('/x?a=1', [off('a', '1')])).toBe('/x')
  })

  it('escapes only what breaks the query and keeps variables readable', () => {
    expect(syncUrlFromParams('/x', [on('q', 'a&b #1+100% é'), on('t', '{{token}}')])).toBe(
      '/x?q=a%26b%20%231%2B100%25%20é&t={{token}}'
    )
  })

  it('does not rewrite params that were not touched', () => {
    const url = '/x?wsdl&q=a+b&v=1'
    const rows = parseQueryParams(url)
    expect(syncUrlFromParams(url, [rows[0], rows[1], on('v', '2')])).toBe('/x?wsdl&q=a+b&v=2')
  })

  it('round-trips through the table', () => {
    const rows = [on('a=b', 'x=y&z'), on('p', '50%25'), on('dup', '1'), on('dup', '1')]
    expect(parseQueryParams(syncUrlFromParams('/x', rows))).toEqual(rows)
  })
})

describe('stored requests', () => {
  it('moves params saved before the sync into the URL', () => {
    expect(toEditableQuery('/x?a=1', [on('b', '2'), off('c', '3')])).toEqual({
      url: '/x?a=1&b=2',
      queryParams: [on('a', '1'), on('b', '2'), off('c', '3')]
    })
  })

  it('stores only rows the URL does not carry, and reopens the same', () => {
    const rows = [on('a', '1'), off('b', '2'), on('')]
    expect(toStoredParams(rows)).toEqual([off('b', '2')])
    expect(toEditableQuery('/x?a=1', toStoredParams(rows))).toEqual({
      url: '/x?a=1',
      queryParams: [on('a', '1'), off('b', '2')]
    })
  })
})

describe('interpolateUrl', () => {
  it('escapes variables used as values, but not twice', () => {
    expect(
      interpolateUrl('{{h}}/x?t={{t}}&u={{u}}', { h: 'http://h', t: 'a+b&c', u: 'a%20b' })
    ).toBe('http://h/x?t=a%2Bb%26c&u=a%20b')
  })

  it('inserts a variable that holds the whole query as is', () => {
    expect(interpolateUrl('/x?{{q}}', { q: 'a=1&b=2' })).toBe('/x?a=1&b=2')
  })
})
