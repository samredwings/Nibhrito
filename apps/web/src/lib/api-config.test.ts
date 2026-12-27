import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiConfigurationError, isApiConnectionError, resolveApiBaseUrl, normalizeApiBaseUrl, verifyApiBaseUrl } from './api-config'

describe('API configuration', () => {
  it('does not use a loopback build URL on a native device', () => {
    expect(resolveApiBaseUrl({ nativePlatform: true, buildValue: 'http://localhost:3001/api' })).toBeNull()
  })

  it('requires an explicit API address on native when no server was configured', () => {
    expect(resolveApiBaseUrl({ nativePlatform: true })).toBeNull()
  })

  it('uses the saved device address before the build-time address', () => {
    expect(resolveApiBaseUrl({
      nativePlatform: true,
      storedValue: 'http://192.168.1.20:3001/api/',
      buildValue: 'https://api.example.com/api',
    })).toBe('http://192.168.1.20:3001/api')
  })

  it('allows the Android emulator host bridge as a native API address', () => {
    expect(resolveApiBaseUrl({ nativePlatform: true, buildValue: 'http://10.0.2.2:3001/api' })).toBe('http://10.0.2.2:3001/api')
  })

  it('keeps the localhost fallback for browser development only', () => {
    expect(resolveApiBaseUrl({ nativePlatform: false })).toBe('http://localhost:3001/api')
  })

  it('rejects API URLs that do not end in /api', () => {
    expect(() => normalizeApiBaseUrl('http://192.168.1.20:3001')).toThrow('must end in /api')
  })

  it('treats an invalid saved API URL as recoverable connection setup', () => {
    let error: unknown
    try {
      resolveApiBaseUrl({ nativePlatform: true, storedValue: 'not a URL' })
    } catch (cause) {
      error = cause
    }

    expect(error).toBeInstanceOf(ApiConfigurationError)
    expect(isApiConnectionError(error)).toBe(true)
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('API server verification', () => {
  it('checks the Nibhrito health endpoint before accepting a server URL', async () => {
    const fetchMock = vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(new Response(
      JSON.stringify({ status: 'ok', version: '0.1.0' }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    ))
    vi.stubGlobal('fetch', fetchMock)

    await expect(verifyApiBaseUrl('http://192.168.1.20:3001/api/'))
      .resolves.toBe('http://192.168.1.20:3001/api')
    expect(fetchMock).toHaveBeenCalledWith('http://192.168.1.20:3001/health', expect.objectContaining({
      method: 'GET',
      cache: 'no-store',
      credentials: 'omit',
    }))
  })

  it('rejects a reachable endpoint that is not a Nibhrito API server', async () => {
    vi.stubGlobal('fetch', vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(new Response(
      JSON.stringify({ status: 'ready' }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    )))

    await expect(verifyApiBaseUrl('https://example.com/api'))
      .rejects.toThrow('does not identify itself as a Nibhrito API server')
  })

  it('does not accept a server that returns an unsuccessful health status', async () => {
    vi.stubGlobal('fetch', vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(new Response('Unavailable', { status: 503 })))

    await expect(verifyApiBaseUrl('http://192.168.1.20:3001/api'))
      .rejects.toThrow('The Nibhrito server responded with HTTP 503')
  })

  it('reports an unreachable API address', async () => {
    vi.stubGlobal('fetch', vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockRejectedValue(new TypeError('Failed to fetch')))

    await expect(verifyApiBaseUrl('http://192.168.1.20:3001/api'))
      .rejects.toThrow('Could not reach the Nibhrito API server')
  })

  it('rejects malformed or empty health responses', async () => {
    vi.stubGlobal('fetch', vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(new Response('null', {
      status: 200,
      headers: { 'content-type': 'application/json' },
    })))

    await expect(verifyApiBaseUrl('http://192.168.1.20:3001/api'))
      .rejects.toThrow('does not identify itself as a Nibhrito API server')
  })
})
