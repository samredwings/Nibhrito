import type { Request, Response, NextFunction } from 'express'
import { verifyPin } from '../lib/pin'
import { prisma } from '../lib/prisma'

const PUBLIC_PATHS = new Set([
  '/health',
  '/api/auth/status',
  '/api/profile/setup',
])

function isPublicPath(req: Request): boolean {
  const path = req.originalUrl.split('?')[0]
  return PUBLIC_PATHS.has(path)
}

export async function localAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (isPublicPath(req)) {
    next()
    return
  }

  // Unauthenticated access is opt-in for local development only. Production
  // and LAN deployments always require the configured PIN.
  if (process.env.NODE_ENV !== 'production' &&
      process.env.NIBHRITO_ALLOW_UNAUTHENTICATED_DEV === 'true') {
    next()
    return
  }

  const pinHeader = req.headers['x-local-pin']
  if (!pinHeader || typeof pinHeader !== 'string') {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Local PIN required' })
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
      res.status(403).json({ error: 'FORBIDDEN', message: 'Invalid local PIN' })
      return
    }
    next()
  } catch (error) {
    console.error('Local auth middleware error:', error)
    res.status(500).json({ error: 'AUTH_FAILED', message: 'Failed to verify local authentication' })
  }
}
