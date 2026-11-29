import { asyncRouter } from '../lib/async-router'
import { prisma } from '../lib/prisma'
import { hashPin } from '../lib/pin'
import { localAuth } from '../middleware/auth'
import { z } from 'zod'

const router = asyncRouter()

const SetupSchema = z.object({
  pin: z.string().min(4).max(64),
  name: z.string().min(1).max(120).optional(),
})

// POST /api/profile/setup - allowed only once, before any profile exists.
router.post('/setup', async (req, res) => {
  const input = SetupSchema.parse(req.body)
  try {
    const profile = await prisma.$transaction(async (tx) => {
      const existing = await tx.localProfile.count()
      if (existing > 0) return null
      return tx.localProfile.create({
        data: { pinHash: hashPin(input.pin), name: input.name ?? null },
        select: { id: true, name: true, createdAt: true },
      })
    }, { isolationLevel: 'Serializable' })

    if (!profile) {
      res.status(409).json({ error: 'ALREADY_CONFIGURED', message: 'A local profile already exists' })
      return
    }
    res.status(201).json({ data: profile })
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2034') {
      res.status(409).json({ error: 'ALREADY_CONFIGURED', message: 'A local profile is being configured' })
      return
    }
    throw error
  }
})

// POST /api/profile/verify - returns 204 only after the supplied header is verified.
router.post('/verify', localAuth, (_req, res) => {
  res.status(204).send()
})

export default router
