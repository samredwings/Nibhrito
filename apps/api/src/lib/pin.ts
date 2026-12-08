import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

const KEYLEN = 32
const PARAMS = { N: 16384, r: 8, p: 1 } as const
const LEGACY_KEYLEN = 64

/**
 * Format: scrypt$N$r$p$saltHex$keyHex
 * Parameters travel with the hash so they can be raised later without
 * invalidating existing profiles.
 */
export function hashPin(pin: string): string {
  const salt = randomBytes(16)
  const key = scryptSync(pin.normalize('NFKC'), salt, KEYLEN, PARAMS)
  return [
    'scrypt', PARAMS.N, PARAMS.r, PARAMS.p, salt.toString('hex'), key.toString('hex'),
  ].join('$')
}

export function verifyPin(pin: string, stored: string): boolean {
  const parts = stored.split('$')
  if (parts[0] !== 'scrypt') return false

  // Accept hashes created by the earlier Batch 2.2 helper until they are
  // replaced on the next PIN setup; new hashes always carry their cost data.
  if (parts.length === 3) {
    const [, saltHex, keyHex] = parts
    if (!/^[a-f0-9]{32}$/i.test(saltHex) || !/^[a-f0-9]{128}$/i.test(keyHex)) return false
    try {
      const expected = Buffer.from(keyHex, 'hex')
      const actual = scryptSync(pin, saltHex, LEGACY_KEYLEN)
      return timingSafeEqual(actual, expected)
    } catch {
      return false
    }
  }

  if (parts.length !== 6) return false
  const [, nText, rText, pText, saltHex, keyHex] = parts
  const N = Number(nText)
  const r = Number(rText)
  const p = Number(pText)
  if (!Number.isSafeInteger(N) || N < 1024 || N > 65536 || (N & (N - 1)) !== 0) return false
  if (!Number.isSafeInteger(r) || r < 1 || r > 8) return false
  if (!Number.isSafeInteger(p) || p < 1 || p > 4) return false
  if (!/^[a-f0-9]{32}$/i.test(saltHex) || !/^[a-f0-9]{64}$/i.test(keyHex)) return false

  try {
    const expected = Buffer.from(keyHex, 'hex')
    const actual = scryptSync(pin.normalize('NFKC'), Buffer.from(saltHex, 'hex'), KEYLEN, { N, r, p, maxmem: 128 * N * r + 1024 * 1024 })
    return timingSafeEqual(actual, expected)
  } catch {
    return false
  }
}

// Backward-compatible names used by the existing host-side PIN setup script.
export const hashLocalPin = hashPin
export const verifyLocalPin = verifyPin


type PinAttemptWindow = {
  failures: number
  windowStartedAt: number
  blockedUntil: number
}

/** Bounded per-client PIN limiter for the single-user local deployment. */
export class PinAttemptLimiter {
  private readonly attempts = new Map<string, PinAttemptWindow>()

  constructor(
    private readonly maxFailures = 5,
    private readonly windowMs = 60_000,
    private readonly lockoutMs = 60_000,
    private readonly maxTrackedClients = 10_000,
  ) {}

  getRetryAfterMs(clientKey: string, now = Date.now()): number {
    const current = this.attempts.get(clientKey)
    if (!current) return 0
    if (current.blockedUntil > now) return current.blockedUntil - now
    // A completed lockout starts a clean attempt window.
    if (current.blockedUntil > 0 || now - current.windowStartedAt >= this.windowMs) {
      this.attempts.delete(clientKey)
    }
    return 0
  }

  recordFailure(clientKey: string, now = Date.now()): number {
    let current = this.attempts.get(clientKey)
    // Also recover correctly if a caller records the first attempt after expiry
    // without first checking getRetryAfterMs().
    if (current?.blockedUntil && current.blockedUntil <= now) current = undefined
    if (!current || now - current.windowStartedAt >= this.windowMs) {
      current = { failures: 0, windowStartedAt: now, blockedUntil: 0 }
    }
    if (current.blockedUntil > now) return current.blockedUntil - now

    current.failures += 1
    if (current.failures >= this.maxFailures) current.blockedUntil = now + this.lockoutMs

    this.attempts.delete(clientKey)
    this.attempts.set(clientKey, current)
    for (const [key, entry] of this.attempts) {
      if (now - entry.windowStartedAt >= this.windowMs && entry.blockedUntil <= now) this.attempts.delete(key)
    }
    while (this.attempts.size > this.maxTrackedClients) {
      const oldest = this.attempts.keys().next().value
      if (oldest === undefined) break
      this.attempts.delete(oldest)
    }
    return Math.max(0, current.blockedUntil - now)
  }

  reset(clientKey: string): void {
    this.attempts.delete(clientKey)
  }
}
