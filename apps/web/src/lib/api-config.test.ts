import { describe, expect, it } from 'vitest'
import { resolveApiBaseUrl, normalizeApiBaseUrl } from './api-config'

describe('Android API configuration', () => {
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
})
