import { asyncRouter } from '../lib/async-router'
import { prisma } from '../lib/prisma'
import { CharacterCreateSchema, CharacterUpdateSchema } from '@nibhrito/contracts'
import { ZodError } from 'zod'

const router = asyncRouter()

async function ensureDefaultUserCharacter() {
  const existing = await prisma.character.findFirst({ where: { isDefaultUser: true } })
  if (existing) return existing

  const profile = await prisma.localProfile.findFirst({ orderBy: { createdAt: 'asc' } })
  try {
    return await prisma.character.create({
      data: {
        name: profile?.name?.trim() || 'You',
        isDefaultUser: true,
        language: 'en',
        personality: 'The user-controlled character in a story. Their choices, words, feelings, and actions belong to the user.',
        backstory: 'Default user character. Adapt to the story role selected by the user; do not invent personal history beyond what the user provides.',
        roleplayInstructions: 'This character is controlled by the user, not the AI. Never write their dialogue, thoughts, feelings, consent, decisions, or actions. Leave their next move open for the user.',
      },
    })
  } catch (error) {
    // A concurrent request may have created the single default user row first.
    const raced = await prisma.character.findFirst({ where: { isDefaultUser: true } })
    if (raced) return raced
    throw error
  }
}

// GET /api/characters
router.get('/', async (_req, res) => {
  try {
    await ensureDefaultUserCharacter()
    const characters = await prisma.character.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { visualProfile: true },
    })
    res.json({ data: characters })
  } catch (err) {
    console.error('Failed to fetch characters:', err)
    res.status(500).json({ error: 'FETCH_FAILED', message: 'Could not fetch characters' })
  }
})

// GET /api/characters/:id
router.get('/:id', async (req, res) => {
  try {
    const character = await prisma.character.findUnique({
      where: { id: req.params.id },
      include: { visualProfile: true },
    })

    if (!character) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Character not found' })
      return
    }

    res.json({ data: character })
  } catch (err) {
    console.error('Failed to fetch character:', err)
    res.status(500).json({ error: 'FETCH_FAILED', message: 'Could not fetch character' })
  }
})

// POST /api/characters
router.post('/', async (req, res) => {
  try {
    const { portraitUrl, ...data } = CharacterCreateSchema.parse(req.body)
    const character = await prisma.character.create({
      data: { ...data, ...(portraitUrl ? { visualProfile: { create: { portraitUrl } } } : {}) },
      include: { visualProfile: true },
    })
    res.status(201).json({ data: character })
  } catch (err) {
    if (err instanceof ZodError || (err instanceof Error && err.name === 'ZodError')) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid request data', details: err instanceof ZodError ? err.issues : (err as Error & { errors?: unknown[] }).errors ?? [] })
      return
    }
    console.error('Failed to create character:', err)
    res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create character' })
  }
})

// PATCH /api/characters/:id
router.patch('/:id', async (req, res) => {
  try {
    const { portraitUrl, ...data } = CharacterUpdateSchema.parse(req.body)
    const character = await prisma.$transaction(async (tx) => {
      await tx.character.update({ where: { id: req.params.id }, data })
      if (portraitUrl !== undefined) {
        if (portraitUrl === null) {
          await tx.visualProfile.deleteMany({ where: { characterId: req.params.id } })
        } else {
          await tx.visualProfile.upsert({
            where: { characterId: req.params.id },
            create: { characterId: req.params.id, portraitUrl },
            update: { portraitUrl },
          })
        }
      }
      return tx.character.findUniqueOrThrow({
        where: { id: req.params.id }, include: { visualProfile: true },
      })
    })
    res.json({ data: character })
  } catch (err) {
    if (err instanceof ZodError || (err instanceof Error && err.name === 'ZodError')) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid request data', details: err instanceof ZodError ? err.issues : (err as Error & { errors?: unknown[] }).errors ?? [] })
      return
    }
    throw err
  }
})

// DELETE /api/characters/:id
router.delete('/:id', async (req, res) => {
  await prisma.character.delete({ where: { id: req.params.id } })
  res.status(204).send()
})

export default router
