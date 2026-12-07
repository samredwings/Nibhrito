export interface LegacyLaunchChecks {
  adultCastEligible: boolean
  sceneConsentConfirmed: boolean
  likenessConsentConfirmed: boolean
}

export function canLaunchLegacyCarnalRoulette(checks: LegacyLaunchChecks): boolean {
  return checks.adultCastEligible && checks.sceneConsentConfirmed && checks.likenessConsentConfirmed
}


/**
 * Build the embedded runtime URL from the Nibhrito character cast.
 * The player is implicit in the runtime, so two character profiles means
 * two runtime partners and a three-person scene. The original configurator
 * supports one through four character partners; reject other counts rather
 * than silently dropping part of the cast.
 */
export function buildLegacyCarnalRouletteUrl(intensity: number, characterCount: number): string | null {
  if (!Number.isInteger(characterCount) || characterCount < 1 || characterCount > 4) return null

  const safeIntensity = Number.isFinite(intensity)
    ? Math.min(10, Math.max(1, Math.round(intensity)))
    : 5
  const params = new URLSearchParams({
    intensity: String(safeIntensity),
    partnerCount: String(characterCount),
  })

  return `/carnal-roulette/index.html?${params.toString()}`
}
