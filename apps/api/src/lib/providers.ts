import type { ProviderAdapter, ProviderConfig } from '@nibhrito/contracts'
import {
  createFakeProvider,
  createHuggingFaceProvider,
  createOllamaProvider,
  createOpenRouterProvider,
} from '@nibhrito/ai-providers'
import { prisma } from './prisma'

export type ProviderSource = 'requested' | 'default' | 'healthy' | 'fake'

export interface ProviderResolution {
  provider: ProviderAdapter
  source: ProviderSource
  dataLeftDevice: boolean
  model: string
}

const LOCAL_ADAPTERS = new Set(['OLLAMA', 'GGUF'])
const CLOUD_ADAPTERS = new Set(['HUGGINGFACE', 'OPENROUTER'])
const HEALTH_CACHE_TTL_MS = 10_000
const healthCache = new Map<string, { expiresAt: number; result: Awaited<ReturnType<ProviderAdapter['health']>> }>()

/** Clear cached checks after a provider configuration change or between isolated tests. */
export function clearProviderHealthCache(): void {
  healthCache.clear()
}

function adapterName(config: ProviderConfig): string {
  return config.adapter.trim().toUpperCase()
}

function endpointFor(config: ProviderConfig): string | null {
  const configured = config.endpoint?.trim()
  if (configured) return configured
  if (adapterName(config) === 'OLLAMA') return process.env.OLLAMA_URL?.trim() || null
  return null
}

function isLoopbackEndpoint(endpoint: string | null): boolean {
  if (!endpoint) return false

  try {
    const rawHostname = new URL(endpoint).hostname.toLowerCase()
    const hostname = rawHostname.startsWith('[') && rawHostname.endsWith(']')
      ? rawHostname.slice(1, -1)
      : rawHostname
    if (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '::1') {
      return true
    }

    const octets = hostname.split('.')
    return octets.length === 4 &&
      octets[0] === '127' &&
      octets.every((octet) => {
        if (!octet || octet.length > 3) return false
        const value = Number(octet)
        return Number.isInteger(value) && value >= 0 && value <= 255 && String(value) === octet
      })
  } catch {
    return false
  }
}

function isLocalFallback(config: ProviderConfig): boolean {
  return LOCAL_ADAPTERS.has(adapterName(config)) && isLoopbackEndpoint(endpointFor(config))
}

function dataLeavesDevice(config: ProviderConfig): boolean {
  const adapter = adapterName(config)
  if (CLOUD_ADAPTERS.has(adapter)) return true
  return !LOCAL_ADAPTERS.has(adapter) || !isLoopbackEndpoint(endpointFor(config))
}

function selectedModel(config: ProviderConfig, env: NodeJS.ProcessEnv = process.env): string {
  const adapter = adapterName(config)
  if (adapter === 'OPENROUTER') return config.model?.trim() || env.OPENROUTER_MODEL?.trim() || 'unconfigured'
  if (adapter === 'HUGGINGFACE') return env.HUGGINGFACE_MODEL?.trim() || 'unconfigured'
  if (adapter === 'OLLAMA') return env.OLLAMA_MODEL?.trim() || 'llama3.1'
  return config.model?.trim() || adapter.toLowerCase()
}

export type ProviderFactory = (config: ProviderConfig) => ProviderAdapter

function unavailableProvider(config: ProviderConfig, reason: string): ProviderAdapter {
  return {
    id: config.id,
    name: config.name,
    capabilities: () => ['TEXT'],
    health: async () => ({ status: 'unavailable', reason }),
    generate: async function* () {
      yield {
        type: 'error' as const,
        error: {
          code: 'INTERNAL' as const,
          message: `${config.name} is unavailable. Check its provider configuration.`,
          retryable: false,
        },
      }
    },
  }
}

function withConfigIdentity(provider: ProviderAdapter, config: ProviderConfig): ProviderAdapter {
  return { ...provider, id: config.id, name: config.name }
}

/** Build an adapter from a database row and host-side credentials. Missing configuration
 * is represented as an unavailable adapter so provider discovery never crashes the API. */
export function createConfiguredProvider(
  config: ProviderConfig,
  env: NodeJS.ProcessEnv = process.env,
): ProviderAdapter {
  const adapter = config.adapter.trim().toUpperCase()

  if (adapter === 'OLLAMA') {
    const baseUrl = config.endpoint?.trim() || env.OLLAMA_URL?.trim()
    if (!baseUrl) return unavailableProvider(config, 'Ollama endpoint is not configured.')
    return withConfigIdentity(createOllamaProvider({
      baseUrl,
      model: env.OLLAMA_MODEL?.trim() || 'llama3.1',
    }), config)
  }

  if (adapter === 'HUGGINGFACE') {
    const apiKey = env.HUGGINGFACE_API_KEY || env.HUGGINGFACE_API_TOKEN || env.HF_TOKEN
    const model = env.HUGGINGFACE_MODEL?.trim()
    if (!apiKey || !model) {
      return unavailableProvider(config, 'Hugging Face credentials or model configuration are missing.')
    }
    return withConfigIdentity(createHuggingFaceProvider({
      apiKey,
      model,
      baseUrl: config.endpoint?.trim() || env.HUGGINGFACE_BASE_URL,
    }), config)
  }

  if (adapter === 'OPENROUTER') {
    const apiKey = env.OPENROUTER_API_KEY
    const model = config.model?.trim() || env.OPENROUTER_MODEL?.trim()
    if (!apiKey || !model) {
      return unavailableProvider(config, 'OpenRouter credentials or model configuration are missing.')
    }
    return withConfigIdentity(createOpenRouterProvider({
      apiKey,
      model,
      baseUrl: config.endpoint?.trim() || env.OPENROUTER_BASE_URL,
      siteUrl: env.OPENROUTER_SITE_URL,
      appName: env.OPENROUTER_APP_NAME || 'Nibhrito',
    }), config)
  }

  if (adapter === 'GGUF') {
    return unavailableProvider(config, 'The GGUF runtime adapter is not implemented yet.')
  }

  return unavailableProvider(config, `Unsupported provider adapter: ${config.adapter}.`)
}

async function healthOf(provider: ProviderAdapter) {
  const cached = healthCache.get(provider.id)
  if (cached && cached.expiresAt > Date.now()) return cached.result
  try {
    const result = await provider.health()
    healthCache.set(provider.id, { expiresAt: Date.now() + HEALTH_CACHE_TTL_MS, result })
    return result
  } catch {
    const result = { status: 'unavailable' as const, reason: 'Provider health check failed.' }
    healthCache.set(provider.id, { expiresAt: Date.now() + HEALTH_CACHE_TTL_MS, result })
    return result
  }
}

/** Selects an explicitly requested provider or healthy configured default.
 * Automatic recovery may use another local adapter, but never silently sends
 * story content to a cloud provider when the selected provider is unavailable. */
export async function chooseProvider(
  configs: readonly ProviderConfig[],
  requestedProviderId?: string,
  factory: ProviderFactory = createConfiguredProvider,
  fakeFactory: () => ProviderAdapter = () => createFakeProvider({
    fixedResponse: 'This is a development response. Configure a provider for a real model.',
  }),
): Promise<ProviderResolution> {
  const enabled = configs.filter((config) => config.isEnabled)

  if (requestedProviderId) {
    const requested = enabled.find((config) => config.id === requestedProviderId)
    if (requested) {
      return {
        provider: factory(requested),
        source: 'requested',
        dataLeftDevice: dataLeavesDevice(requested),
        model: selectedModel(requested),
      }
    }
  }

  const defaultConfig = enabled.find((config) => config.isDefault)
  if (defaultConfig) {
    const defaultProvider = factory(defaultConfig)
    if ((await healthOf(defaultProvider)).status === 'healthy') {
      return {
        provider: defaultProvider,
        source: 'default',
        dataLeftDevice: dataLeavesDevice(defaultConfig),
        model: selectedModel(defaultConfig),
      }
    }
  }

  for (const config of enabled) {
    if (config.id === defaultConfig?.id || !isLocalFallback(config)) continue
    const provider = factory(config)
    if ((await healthOf(provider)).status === 'healthy') {
      return { provider, source: 'healthy', dataLeftDevice: false, model: selectedModel(config) }
    }
  }

  return { provider: fakeFactory(), source: 'fake', dataLeftDevice: false, model: 'development-fallback' }
}

export async function resolveProvider(requestedProviderId?: string): Promise<ProviderResolution> {
  const configs = await prisma.providerConfig.findMany({
    where: { isEnabled: true },
    orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
  })
  return chooseProvider(configs, requestedProviderId)
}
