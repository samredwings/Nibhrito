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
    throw new Error('Enter a valid server URL ending in /api.')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('The server URL must use http:// or https://.')
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('The server URL cannot contain credentials, a query, or a fragment.')
  }

  const pathname = url.pathname.replace(/\/+$/, '')
  if (!pathname.endsWith('/api')) {
    throw new Error('The server URL must end in /api.')
  }

  return `${url.origin}${pathname}`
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
