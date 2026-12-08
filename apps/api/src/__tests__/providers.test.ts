import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderAdapter, ProviderConfig } from '@nibhrito/contracts'
import { chooseProvider, clearProviderHealthCache, createConfiguredProvider } from '../lib/providers'

function provider(id: string, status: 'healthy' | 'unavailable' = 'healthy'): ProviderAdapter {
  return {
    id,
    name: `Provider ${id}`,
    capabilities: () => ['TEXT'],
    health: vi.fn(async () => status === 'healthy'
      ? { status: 'healthy' as const, latencyMs: 1 }
      : { status: 'unavailable' as const, reason: 'offline' }),
    generate: async function* () { yield { type: 'done' as const } },
  }
}

function config(
  id: string,
  isDefault = false,
  adapter = 'OLLAMA',
  endpoint = 'http://127.0.0.1:11434',
): ProviderConfig {
  return { id, name: `Provider ${id}`, adapter, endpoint, isDefault, isEnabled: true }
}

describe('provider selection', () => {
  beforeEach(() => clearProviderHealthCache())
  it('uses an explicitly requested enabled provider before the default', async () => {
    const configs = [config('default', true), config('chosen')]
    const result = await chooseProvider(configs, 'chosen', (row) => provider(row.id), () => provider('fake'))

    expect(result.provider.id).toBe('chosen')
    expect(result.source).toBe('requested')
  })

  it('uses a healthy default provider before other configured providers', async () => {
    const configs = [config('backup'), config('default', true)]
    const result = await chooseProvider(configs, undefined, (row) => provider(row.id), () => provider('fake'))

    expect(result.provider.id).toBe('default')
    expect(result.source).toBe('default')
    expect(result.dataLeftDevice).toBe(false)
  })

  it('falls back to another healthy provider when the default is unavailable', async () => {
    const configs = [config('default', true), config('backup')]
    const result = await chooseProvider(
      configs,
      undefined,
      (row) => provider(row.id, row.id === 'default' ? 'unavailable' : 'healthy'),
      () => provider('fake'),
    )

    expect(result.provider.id).toBe('backup')
    expect(result.source).toBe('healthy')
    expect(result.dataLeftDevice).toBe(false)
  })

  it('does not silently fall back from an unavailable local default to a cloud provider', async () => {
    const configs = [
      config('ollama', true),
      config('openrouter', false, 'OPENROUTER'),
    ]
    const result = await chooseProvider(
      configs,
      undefined,
      (row) => provider(row.id, row.id === 'ollama' ? 'unavailable' : 'healthy'),
      () => provider('fake'),
    )

    expect(result.provider.id).toBe('fake')
    expect(result.source).toBe('fake')
    expect(result.dataLeftDevice).toBe(false)
  })

  it('uses a cloud provider only when the owner deliberately makes it the default', async () => {
    const result = await chooseProvider(
      [config('openrouter', true, 'OPENROUTER')],
      undefined,
      (row) => provider(row.id),
      () => provider('fake'),
    )

    expect(result.provider.id).toBe('openrouter')
    expect(result.source).toBe('default')
    expect(result.dataLeftDevice).toBe(true)
  })

  it('marks a non-loopback Ollama endpoint as off-device when explicitly selected', async () => {
    const result = await chooseProvider(
      [config('remote-ollama', true, 'OLLAMA', 'https://ollama.example/api')],
      undefined,
      (row) => provider(row.id),
      () => provider('fake'),
    )

    expect(result.provider.id).toBe('remote-ollama')
    expect(result.dataLeftDevice).toBe(true)
  })

  it('does not automatically fail over to a non-loopback Ollama endpoint', async () => {
    const configs = [
      config('local-ollama', true),
      config('remote-ollama', false, 'OLLAMA', 'https://ollama.example/api'),
    ]
    const result = await chooseProvider(
      configs,
      undefined,
      (row) => provider(row.id, row.id === 'local-ollama' ? 'unavailable' : 'healthy'),
      () => provider('fake'),
    )

    expect(result.provider.id).toBe('fake')
    expect(result.source).toBe('fake')
    expect(result.dataLeftDevice).toBe(false)
  })

  it('falls back to the fake adapter only when no configured provider is healthy', async () => {
    const result = await chooseProvider(
      [config('default', true), config('backup')],
      undefined,
      (row) => provider(row.id, 'unavailable'),
      () => provider('fake'),
    )

    expect(result.provider.id).toBe('fake')
    expect(result.source).toBe('fake')
  })

  it('returns an unavailable adapter instead of throwing when provider credentials are missing', async () => {
    const configured = createConfiguredProvider(
      { ...config('hf'), adapter: 'HUGGINGFACE', endpoint: null },
      {},
    )
    const health = await configured.health()

    expect(health.status).toBe('unavailable')
    if (health.status === 'unavailable') expect(health.reason).toContain('credentials')
  })

  it('configures OpenRouter from API-host environment variables without exposing its key in provider metadata', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const configured = createConfiguredProvider(
        { ...config('openrouter', true, 'OPENROUTER'), endpoint: null },
        {
          OPENROUTER_API_KEY: 'fixture-openrouter-secret',
          OPENROUTER_MODEL: 'provider/model-id',
          OPENROUTER_SITE_URL: 'https://nibhrito.example',
          OPENROUTER_APP_NAME: 'Nibhrito Test',
        },
      )

      expect(await configured.health()).toMatchObject({ status: 'healthy' })
      expect(fetchMock).toHaveBeenCalledWith(
        'https://openrouter.ai/api/v1/models',
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: 'Bearer fixture-openrouter-secret',
            'HTTP-Referer': 'https://nibhrito.example',
            'X-Title': 'Nibhrito Test',
          }),
        }),
      )
      expect(configured).not.toHaveProperty('apiKey')
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('prefers the persisted OpenRouter model over the API-host fallback', async () => {
    const fetchMock = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => new Response('data: [DONE]\n\n', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    try {
      const configured = createConfiguredProvider(
        { ...config('openrouter', true, 'OPENROUTER'), endpoint: null, model: 'google/gemma-4-26b-a4b-it:free' },
        { OPENROUTER_API_KEY: 'fixture-openrouter-secret', OPENROUTER_MODEL: 'fallback/model' },
      )
      fetchMock.mockResolvedValueOnce(new Response('data: [DONE]\n\n', { status: 200 }))
      const events = []
      for await (const event of configured.generate({ model: 'test', messages: [{ role: 'user', content: 'hello' }] })) events.push(event)
      const requestBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? '{}'))
      expect(requestBody.model).toBe('google/gemma-4-26b-a4b-it:free')
      expect(events).toContainEqual({ type: 'done' })
    } finally { vi.unstubAllGlobals() }
  })

  it('reports OpenRouter unavailable until both the server key and model are configured', async () => {
    const configured = createConfiguredProvider(
      { ...config('openrouter', true, 'OPENROUTER'), endpoint: null },
      {},
    )

    const health = await configured.health()
    expect(health.status).toBe('unavailable')
    if (health.status === 'unavailable') expect(health.reason).toContain('credentials or model')
  })

  it('reports unsupported provider adapters as unavailable', async () => {
    const configured = createConfiguredProvider(
      { ...config('gguf'), adapter: 'GGUF' },
      {},
    )

    expect((await configured.health()).status).toBe('unavailable')
  })
})
