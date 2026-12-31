import 'dotenv/config'
import { createApp } from './app'
import { prisma } from './lib/prisma'
import { assertSafeApiExposure, isLoopbackHost } from './lib/network-security'
import { bootstrapInitialOwnerProfile } from './lib/owner-profile-bootstrap'

const app = createApp()
const PORT = Number.parseInt(process.env.PORT || '3001', 10)
const HOST = process.env.NIBHRITO_API_HOST || '127.0.0.1'
const isLoopback = isLoopbackHost(HOST)

async function startServer(): Promise<void> {
  // Consume the one-time cloud bootstrap value before starting the HTTP listener.
  // If a profile already exists, the helper never replaces its PIN hash.
  const initialOwnerPin = process.env.NIBHRITO_INITIAL_OWNER_PIN
  delete process.env.NIBHRITO_INITIAL_OWNER_PIN
  const bootstrapResult = await bootstrapInitialOwnerProfile(initialOwnerPin)
  if (bootstrapResult === 'created') {
    console.info('Initial owner PIN provisioned from NIBHRITO_INITIAL_OWNER_PIN.')
  } else if (bootstrapResult === 'existing' && initialOwnerPin !== undefined) {
    console.info('Existing owner profile kept; initial bootstrap PIN was ignored.')
  }

  const pinEnforcementEnabled = process.env.NIBHRITO_REQUIRE_LOCAL_PIN === 'true'
  let profileConfigured = isLoopback

  if (!isLoopback && pinEnforcementEnabled) {
    const profile = await prisma.localProfile.findFirst({ select: { id: true } })
    profileConfigured = Boolean(profile)
  }

  const developmentBypassEnabled =
    process.env.NODE_ENV !== 'production' &&
    process.env.NIBHRITO_ALLOW_UNAUTHENTICATED_DEV === 'true'
  assertSafeApiExposure(HOST, pinEnforcementEnabled, profileConfigured, developmentBypassEnabled)

  app.listen(PORT, HOST, () => {
    console.log(`Nibhrito API server running at http://${HOST}:${PORT}`)
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`)
    console.log(`Local PIN enforcement: ${pinEnforcementEnabled ? 'enabled' : 'disabled (loopback only)'}`)
    console.log(`Embedding provider: ${process.env.NIBHRITO_EMBEDDING_PROVIDER || 'hash (default)'}`)
  })
}

if (process.env.NODE_ENV !== 'test') {
  void startServer().catch(async (error) => {
    console.error('Nibhrito API startup refused:', error)
    await prisma.$disconnect().catch(() => undefined)
    process.exitCode = 1
  })
}

export { app }
export default app
