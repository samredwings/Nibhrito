/**
 * Cloud processing is opt-in. Missing, malformed or false consent must never
 * authorize content to leave the device.
 */
export function requiresExternalProcessingConsent(
  dataLeavesDevice: boolean,
  allowExternalProcessing: boolean | undefined,
): boolean {
  return dataLeavesDevice && allowExternalProcessing !== true
}
