import { Capacitor } from '@capacitor/core'

export const API_BASE_STORAGE_KEY = 'nibhrito.apiBaseUrl'
export const DEFAULT_WEB_API_BASE = 'http://localhost:3001/api'

export class ApiConfigurationError extends Error {
  constructor(message = 'Connect this app to your Nibhrito API server to continue.') {
    super(message)
    this.name = 'ApiConfigurationError'
  }
}

export function normalizeApiBaseUrl(value: string): string {
  const trimmed = value.trim()
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    throw new ApiConfigurationError('Enter a valid server URL ending in /api.')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ApiConfigurationError('The server URL must use http:// or https://.')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new ApiConfigurationError('The server URL cannot contain credentials, a query, or a fragment.')
  }

  const pathname = url.pathname.replace(/\/+$/, '')
  if (!pathname.endsWith('/api')) {
    throw new ApiConfigurationError('The server URL must end in /api.')
  }

  return url.origin + pathname
}

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return host === 'localhost' || host.endsWith('.localhost') || host === '::1' ||
    host === '0.0.0.0' || /^127(?:\.\d{1,3}){3}$/.test(host)
}

export function resolveApiBaseUrl(options: {
  nativePlatform: boolean
  storedValue?: string | null
  buildValue?: string | null
}): string | null {
  const candidate = options.storedValue?.trim() || options.buildValue?.trim()
  if (!candidate) return options.nativePlatform ? null : DEFAULT_WEB_API_BASE

  const normalized = normalizeApiBaseUrl(candidate)
  if (options.nativePlatform && isLoopbackHost(new URL(normalized).hostname)) return null
  return normalized
}

export function getSavedApiBaseUrl(): string {
  if (typeof window === 'undefined') return ''
  return window.localStorage.getItem(API_BASE_STORAGE_KEY) ?? ''
}

export async function verifyApiBaseUrl(value: string): Promise<string> {
  const normalized = normalizeApiBaseUrl(value)
  const healthUrl = new URL(normalized)
  healthUrl.pathname = healthUrl.pathname.replace(/\/api$/, '/health')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6_000)
  let response: Response
  try {
    response = await fetch(healthUrl.toString(), {
      method: 'GET',
      headers: { accept: 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    })
  } catch {
    if (controller.signal.aborted) {
      throw new Error('The Nibhrito server check timed out. Check the address and try again.')
    }
    throw new Error('Could not reach the Nibhrito API server. Check the address and make sure the phone and computer are on the same network.')
  } finally {
    clearTimeout(timeout)
  }

  if (!response.ok) {
    throw new Error('The Nibhrito server responded with HTTP ' + response.status + '.')
  }

  let health: unknown
  try {
    health = await response.json()
  } catch {
    throw new Error('The server returned an invalid health response. Enter the base URL of your Nibhrito API.')
  }
  if (!health || typeof health !== 'object' || (health as { status?: unknown }).status !== 'ok') {
    throw new Error('The address does not identify itself as a Nibhrito API server.')
  }

  return normalized
}

export function saveApiBaseUrl(value: string): string {
  const normalized = normalizeApiBaseUrl(value)
  if (typeof window === 'undefined') throw new ApiConfigurationError('Server settings can only be saved in the app.')
  window.localStorage.setItem(API_BASE_STORAGE_KEY, normalized)
  return normalized
}

export function getApiBaseUrl(): string {
  const storedValue = typeof window === 'undefined' ? null : window.localStorage.getItem(API_BASE_STORAGE_KEY)
  const resolved = resolveApiBaseUrl({
    nativePlatform: Capacitor.isNativePlatform(),
    storedValue,
    buildValue: process.env.NEXT_PUBLIC_API_URL,
  })
  if (!resolved) throw new ApiConfigurationError()
  return resolved
}

export function isApiConnectionError(error: unknown): boolean {
  return error instanceof ApiConfigurationError || error instanceof TypeError
}
