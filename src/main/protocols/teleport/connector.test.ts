import { describe, expect, it, vi } from 'vitest'
import { chooseConnector, discoverConnector, parseTeleportWebConfig } from './connector'

const config = (auth: unknown) => `var GRV_CONFIG = ${JSON.stringify({ auth, edition: 'oss' })};`
const provider = (name: string) => ({ name, type: 'oidc', displayName: name })
const local = (...names: string[]) =>
  config({ authType: 'local', defaultConnectorName: '', providers: names.map(provider) })
const answer = (body: string, status = 200) => vi.fn(async () => new Response(body, { status }))

describe('Teleport login connector', () => {
  it('uses the only SSO connector when the cluster defaults to passwords', async () => {
    const fetchImpl = answer(local('entra'))
    await expect(discoverConnector('bastion.example.com:443', fetchImpl)).resolves.toBe('entra')
    expect(fetchImpl).toHaveBeenCalledWith(
      'https://bastion.example.com:443/web/config.js',
      expect.objectContaining({ credentials: 'omit' })
    )
  })

  it('asks the user to pick when there are several', async () => {
    await expect(discoverConnector('b:443', answer(local('entra', 'github')))).rejects.toThrow(
      /entra, github.*Conector de login \(SSO\)/
    )
  })

  it('keeps the cluster default without providers or when it is already SSO', async () => {
    await expect(discoverConnector('b:443', answer(local()))).resolves.toBeNull()
    expect(
      chooseConnector(parseTeleportWebConfig(config({ authType: 'local', providers: null })))
    ).toBeNull()
    const sso = config({
      authType: 'oidc',
      defaultConnectorName: 'entra',
      providers: [provider('entra'), provider('other')]
    })
    await expect(discoverConnector('b:443', answer(sso))).resolves.toBeNull()
  })

  it.each([
    ['html', '<!doctype html><title>404</title>'],
    ['broken JSON', 'var GRV_CONFIG = {"auth":;'],
    ['no auth', 'var GRV_CONFIG = {};'],
    ['code instead of JSON', 'var GRV_CONFIG = {auth: globalThis.pwned = true};'],
    ['empty', '']
  ])('ignores an invalid answer: %s', async (_name, body) => {
    expect(parseTeleportWebConfig(body)).toBeNull()
    await expect(discoverConnector('b:443', answer(body))).resolves.toBeNull()
    expect(globalThis).not.toHaveProperty('pwned')
  })

  it('never blocks the login when the request fails', async () => {
    const down = vi.fn(async () => Promise.reject(new Error('ECONNREFUSED')))
    await expect(discoverConnector('b:443', down)).resolves.toBeNull()
    await expect(discoverConnector('b:443', answer(local('entra'), 500))).resolves.toBeNull()
  })

  it('gives up on a bastion that never answers', async () => {
    const hang = (_url: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) =>
        init.signal?.addEventListener('abort', () => reject(new Error('timeout')))
      )
    await expect(discoverConnector('b:443', hang, 20)).resolves.toBeNull()
  })

  it('does not pass on a connector name outside the allowed characters', async () => {
    await expect(discoverConnector('b:443', answer(local('x --proxy=evil')))).resolves.toBeNull()
  })
})
