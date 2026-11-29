import type { Request, Response, NextFunction } from 'express'
import { prisma } from '../lib/prisma'
import { verifyPin } from '../lib/pin'

const WINDOW_MS = 60_000
const MAX_FAILURES = 8
const failures: number[] = []

function throttled(): boolean {
  const cutoff = Date.now() - WINDOW_MS
  while (failures.length > 0 && failures[0] < cutoff) failures.shift()
  return failures.length >= MAX_FAILURES
}

/**
 * Single-user PIN gate. Fails closed: with no LocalProfile row, every protected
 * API request is rejected. The profile setup route is mounted before this gate.
 */
export async function localAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (process.env.NIBHRITO_AUTH === 'off' && process.env.NODE_ENV !== 'production') {
    next()
    return
  }

  if (throttled()) {
    res.status(429).json({ error: 'TOO_MANY_ATTEMPTS', message: 'Try again in a minute' })
    return
  }

  const header = req.headers['x-local-pin']
  const pin = Array.isArray(header) ? header[0] : header
  if (!pin) {
    res.status(401).json({ error: 'UNAUTHORIZED', message: 'PIN required' })
    return
  }

  try {
    const profile = await prisma.localProfile.findFirst({
      orderBy: { createdAt: 'asc' },
      select: { id: true, pinHash: true },
    })
    if (!profile) {
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'No local profile is configured' })
      return
    }

    if (!verifyPin(pin, profile.pinHash)) {
      failures.push(Date.now())
      res.status(401).json({ error: 'UNAUTHORIZED', message: 'Incorrect PIN' })
      return
    }

    failures.length = 0
    next()
  } catch {
    console.error('Local PIN verification is temporarily unavailable.')
    res.status(503).json({ error: 'AUTH_UNAVAILABLE', message: 'PIN verification is temporarily unavailable.' })
  }
}
