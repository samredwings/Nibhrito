import { describe, expect, it } from 'vitest'
import { hashLocalPin, PinAttemptLimiter, verifyLocalPin } from '../lib/pin'

describe('local PIN hashing', () => {
  it('verifies the correct PIN using a salted scrypt hash', () => {
    const hash = hashLocalPin('482951')
    expect(hash).not.toContain('482951')
    expect(verifyLocalPin('482951', hash)).toBe(true)
  })

  it('rejects an incorrect PIN and malformed stored hashes', () => {
    const hash = hashLocalPin('482951')
    expect(verifyLocalPin('482952', hash)).toBe(false)
    expect(verifyLocalPin('482951', 'not-a-hash')).toBe(false)
  })

  it('uses a different salt for each stored PIN hash', () => {
    expect(hashLocalPin('482951')).not.toBe(hashLocalPin('482951'))
  })
})


describe('PIN attempt limiting', () => {
  it('locks an address after five failures, then starts a fresh window after cooldown', () => {
    const limiter = new PinAttemptLimiter(5, 60_000, 30_000)
    for (let attempt = 0; attempt < 4; attempt += 1) {
      expect(limiter.recordFailure('192.0.2.10', 1_000 + attempt)).toBe(0)
    }
    expect(limiter.recordFailure('192.0.2.10', 1_004)).toBe(30_000)
    expect(limiter.getRetryAfterMs('192.0.2.10', 1_005)).toBe(29_999)
    expect(limiter.getRetryAfterMs('192.0.2.10', 31_005)).toBe(0)
    expect(limiter.recordFailure('192.0.2.10', 31_006)).toBe(0)
  })

  it('tracks addresses independently and clears successful verification attempts', () => {
    const limiter = new PinAttemptLimiter(2, 60_000, 60_000)
    limiter.recordFailure('192.0.2.10', 5_000)
    expect(limiter.getRetryAfterMs('192.0.2.11', 5_000)).toBe(0)
    limiter.recordFailure('192.0.2.10', 5_001)
    expect(limiter.getRetryAfterMs('192.0.2.10', 5_002)).toBeGreaterThan(0)
    limiter.reset('192.0.2.10')
    expect(limiter.getRetryAfterMs('192.0.2.10', 5_003)).toBe(0)
  })
})
