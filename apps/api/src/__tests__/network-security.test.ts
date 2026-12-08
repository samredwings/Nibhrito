import { describe, expect, it } from 'vitest'
import { assertSafeApiExposure, isLoopbackHost } from '../lib/network-security'

describe('API network exposure policy', () => {
  it('recognizes the explicitly supported loopback hosts', () => {
    expect(isLoopbackHost('127.0.0.1')).toBe(true)
    expect(isLoopbackHost('localhost')).toBe(true)
    expect(isLoopbackHost('::1')).toBe(true)
    expect(isLoopbackHost('0.0.0.0')).toBe(false)
  })

  it('allows loopback without a PIN profile', () => {
    expect(() => assertSafeApiExposure('127.0.0.1', false, false)).not.toThrow()
  })

  it('rejects an exposed listener without PIN enforcement or a configured profile', () => {
    expect(() => assertSafeApiExposure('0.0.0.0', false, true)).toThrow(/PIN enforcement/)
    expect(() => assertSafeApiExposure('0.0.0.0', true, false)).toThrow(/profile PIN/)
  })

  it('allows LAN exposure only after PIN enforcement and profile setup', () => {
    expect(() => assertSafeApiExposure('0.0.0.0', true, true)).not.toThrow()
  })

  it('rejects the development auth bypass on an exposed listener', () => {
    expect(() => assertSafeApiExposure('0.0.0.0', true, true, true)).toThrow(/development authentication bypass/)
    expect(() => assertSafeApiExposure('127.0.0.1', false, false, true)).not.toThrow()
  })
})
