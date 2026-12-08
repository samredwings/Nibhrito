export function isLoopbackHost(host: string): boolean {
  return ['127.0.0.1', 'localhost', '::1'].includes(host.trim().toLowerCase())
}

/** Require PIN middleware and an already-configured profile before LAN bind. */
export function assertSafeApiExposure(
  host: string,
  pinEnforcementEnabled: boolean,
  profileConfigured: boolean,
  developmentBypassEnabled = false,
): void {
  if (isLoopbackHost(host)) return
  if (developmentBypassEnabled) {
    throw new Error('Refusing to expose the Nibhrito API while the development authentication bypass is enabled.')
  }
  if (!pinEnforcementEnabled) {
    throw new Error(
      'Refusing to bind the Nibhrito API to a non-loopback interface without PIN enforcement. ' +
      'Set NIBHRITO_REQUIRE_LOCAL_PIN=true and configure a local profile first.',
    )
  }
  if (!profileConfigured) {
    throw new Error(
      'Refusing to expose the Nibhrito API before a local profile PIN exists. ' +
      'Bind to 127.0.0.1, configure the PIN, then restart with LAN access enabled.',
    )
  }
}
