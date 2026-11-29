import { describe, expect, it, vi } from 'vitest'
import type { ProviderAdapter, ProviderConfig } from '@nibhrito/contracts'
import { chooseProvider, createConfiguredProvider } from '../lib/providers'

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

function config(id: string, isDefault = false): ProviderConfig {
  return { id, name: `Provider ${id}`, adapter: 'OLLAMA', endpoint: 'http://127.0.0.1:11434', isDefault, isEnabled: true }
}

describe('provider selection', () => {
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

  it('reports unsupported provider adapters as unavailable', async () => {
    const configured = createConfiguredProvider(
      { ...config('gguf'), adapter: 'GGUF' },
      {},
    )

    expect((await configured.health()).status).toBe('unavailable')
  })
})
