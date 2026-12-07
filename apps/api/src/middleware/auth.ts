import type { Request, Response, NextFunction } from 'express'
import { verifyPin } from '../lib/pin'
import { prisma } from '../lib/prisma'

const PUBLIC_PATHS = [
  '/health',
  '/api/auth/status',
  '/api/profile/setup',
]

export async function localAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  // Allow whitelisted public endpoints without PIN
  if (PUBLIC_PATHS.some((path) => req.path === path || req.originalUrl.split('?')[0] === path)) {
    return next()
  }

  // Bypass authentication when running tests or development unless strict PIN enforcement is set
  if (process.env.NODE_ENV !== 'production' && !process.env.ENFORCE_LOCAL_PIN) {
    return next()
  }

  const pinHeader = req.headers['x-local-pin']
  if (!pinHeader || typeof pinHeader !== 'string') {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'Local PIN required' })
    return
  }

  try {
    const profile = await prisma.localProfile.findFirst({
      orderBy: { createdAt: 'asc' },
    })

    if (!profile) {
      // If no profile exists yet, allow initial configuration
      return next()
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
