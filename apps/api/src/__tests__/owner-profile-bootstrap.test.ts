import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { prisma } from '../lib/prisma'
import { bootstrapInitialOwnerProfile } from '../lib/owner-profile-bootstrap'
import { verifyPin } from '../lib/pin'

describe('single-owner cloud PIN bootstrap', () => {
  beforeEach(async () => {
    await prisma.localProfile.deleteMany()
  })

  afterEach(async () => {
    await prisma.localProfile.deleteMany()
  })

  it('skips bootstrap when no one-time environment value was supplied', async () => {
    await expect(bootstrapInitialOwnerProfile(undefined)).resolves.toBe('skipped')
    await expect(prisma.localProfile.count()).resolves.toBe(0)
  })

  it('rejects weak or out-of-range remote bootstrap values', async () => {
    await expect(bootstrapInitialOwnerProfile('1234')).rejects.toThrow(/8 and 64 characters/)
    await expect(bootstrapInitialOwnerProfile('x'.repeat(65))).rejects.toThrow(/8 and 64 characters/)
    await expect(prisma.localProfile.count()).resolves.toBe(0)
  })

  it('creates exactly one profile and stores only a verifiable scrypt hash', async () => {
    const pin = 'cloud-owner-passphrase-2026'

    await expect(bootstrapInitialOwnerProfile(pin)).resolves.toBe('created')

    const profile = await prisma.localProfile.findFirst()
    expect(profile).not.toBeNull()
    expect(profile?.pinHash).not.toBe(pin)
    expect(profile?.pinHash).toMatch(/^scrypt\$/)
    expect(verifyPin(pin, profile!.pinHash)).toBe(true)
    await expect(prisma.localProfile.count()).resolves.toBe(1)
  })

  it("never overwrites an existing owner PIN during a later deployment", async () => {
    const originalPin = 'original-owner-passphrase'
    const replacementPin = 'replacement-owner-passphrase'

    await expect(bootstrapInitialOwnerProfile(originalPin)).resolves.toBe('created')
    await expect(bootstrapInitialOwnerProfile(replacementPin)).resolves.toBe('existing')

    const profile = await prisma.localProfile.findFirst()
    expect(profile).not.toBeNull()
    expect(verifyPin(originalPin, profile!.pinHash)).toBe(true)
    expect(verifyPin(replacementPin, profile!.pinHash)).toBe(false)
    await expect(prisma.localProfile.count()).resolves.toBe(1)
  })
})
