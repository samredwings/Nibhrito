import { prisma } from './prisma'
import { hashPin } from './pin'

export type OwnerProfileBootstrapResult = 'skipped' | 'created' | 'existing'

/**
 * Provision the one local owner before an internet/LAN listener is opened.
 * The environment value is an initial secret only: an existing profile is
 * never overwritten, so a redeploy cannot silently rotate the owner's PIN.
 */
export async function bootstrapInitialOwnerProfile(
  initialPin: string | undefined,
): Promise<OwnerProfileBootstrapResult> {
  if (initialPin === undefined) return 'skipped'

  // Remote bootstrap uses a longer secret than the four-character minimum
  // retained by the local first-run UI. The API itself still stores only scrypt.
  if (initialPin.length < 8 || initialPin.length > 64) {
    throw new Error(
      'NIBHRITO_INITIAL_OWNER_PIN must contain between 8 and 64 characters. ' +
      'Use a strong, unique PIN or passphrase for a remotely reachable server.',
    )
  }

  return prisma.$transaction(async (tx) => {
    const existing = await tx.localProfile.findFirst({ select: { id: true } })
    if (existing) return 'existing'

    await tx.localProfile.create({
      data: { pinHash: hashPin(initialPin) },
      select: { id: true },
    })
    return 'created'
  }, { isolationLevel: 'Serializable' })
}
