import type { Request, Response, NextFunction } from 'express'
import { PinAttemptLimiter, verifyPin } from '../lib/pin'
import { prisma } from '../lib/prisma'
import { isLoopbackHost } from '../lib/network-security'

const pinAttempts = new PinAttemptLimiter(5, 60_000, 60_000)

const PUBLIC_PATHS = new Set([
  '/health',
  '/api/auth/status',
  '/api/profile/setup',
])

function isPublicPath(req: Request): boolean {
  return PUBLIC_PATHS.has(req.originalUrl.split('?')[0])
}

export async function localAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (isPublicPath(req)) {
    next()
    return
  }

  // Test runs are isolated. For local development, bypass is explicit and must
  // never be enabled in production or on an exposed/LAN listener.
  const devBypassAllowed =
    process.env.NODE_ENV !== 'production' &&
    process.env.NIBHRITO_ALLOW_UNAUTHENTICATED_DEV === 'true' &&
    isLoopbackHost(process.env.NIBHRITO_API_HOST || '127.0.0.1')
  if (process.env.NODE_ENV === 'test' || devBypassAllowed) {
    next()
    return
  }

  const pinHeader = req.headers['x-local-pin']
  if (!pinHeader || typeof pinHeader !== 'string') {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Local PIN required' })
    return
  }

  const clientKey = req.ip || req.socket.remoteAddress || 'unknown'
  const retryAfterMs = pinAttempts.getRetryAfterMs(clientKey)
  if (retryAfterMs > 0) {
    res.setHeader('Retry-After', String(Math.ceil(retryAfterMs / 1000)))
    res.status(429).json({ error: 'RATE_LIMITED', message: 'Too many incorrect PIN attempts. Try again later.' })
    return
  }

  try {
    const profile = await prisma.localProfile.findFirst({ orderBy: { createdAt: 'asc' } })
    if (!profile) {
      res.status(428).json({
        error: 'PROFILE_NOT_CONFIGURED',
        message: 'Configure a local PIN before using protected API endpoints.',
      })
      return
    }

    if (!verifyPin(pinHeader, profile.pinHash)) {
      pinAttempts.recordFailure(clientKey)
      res.status(403).json({ error: 'FORBIDDEN', message: 'Invalid local PIN' })
      return
    }
    pinAttempts.reset(clientKey)
    next()
  } catch (error) {
    console.error('Local auth middleware error:', error)
    res.status(500).json({ error: 'AUTH_FAILED', message: 'Failed to verify local authentication' })
  }
}
