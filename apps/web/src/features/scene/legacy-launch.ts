export interface LegacyLaunchChecks {
  adultCastEligible: boolean
  sceneConsentConfirmed: boolean
  likenessConsentConfirmed: boolean
}

export function canLaunchLegacyCarnalRoulette(checks: LegacyLaunchChecks): boolean {
  return checks.adultCastEligible && checks.sceneConsentConfirmed && checks.likenessConsentConfirmed
}
