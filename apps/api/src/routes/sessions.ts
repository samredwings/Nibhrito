import { ZodError } from 'zod'
import { asyncRouter } from '../lib/async-router'
import messages from './messages'
import { prisma } from '../lib/prisma'
import {
  SessionCreateSchema,
  SessionUpdateSchema,
  ParticipantCreateSchema,
} from '@nibhrito/contracts'

const router = asyncRouter()

const select = {
  participants: { include: { character: { include: { visualProfile: true } } } },
} as const

// GET /api/sessions
router.get('/', async (_req, res) => {
  const sessions = await prisma.session.findMany({
    orderBy: { updatedAt: 'desc' },
    include: select,
  })
  res.json({ data: sessions })
})

// GET /api/sessions/:sessionId/participants
// Retained for compatibility with clients that use the original endpoint.
router.get('/:sessionId/participants', async (req, res) => {
  const session = await prisma.session.findUnique({
    where: { id: req.params.sessionId },
    select: { id: true },
  })
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
    return
  }

  const participants = await prisma.sessionParticipant.findMany({
    where: { sessionId: session.id },
    include: { character: true },
    orderBy: { id: 'asc' },
  })
  res.json({ data: participants })
})

// GET /api/sessions/:id
router.get('/:id', async (req, res) => {
  const session = await prisma.session.findUnique({
    where: { id: req.params.id },
    include: {
      ...select,
      messages: { orderBy: { createdAt: 'asc' } },
      sceneState: true,
    },
  })
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
    return
  }
  res.json({ data: session })
})

// POST /api/sessions
router.post('/', async (req, res) => {
  try {
    const input = SessionCreateSchema.parse(req.body)
    const characterIds = input.characterIds

    const found = await prisma.character.findMany({
      where: { id: { in: characterIds } },
      select: { id: true, name: true },
    })
    if (found.length !== characterIds.length) {
      const known = new Set(found.map((c) => c.id))
      res.status(400).json({
        error: 'UNKNOWN_CHARACTER',
        message: 'One or more characters do not exist',
        details: characterIds.filter((id) => !known.has(id)),
      })
      return
    }

    const session = await prisma.$transaction(async (tx) => {
      const created = await tx.session.create({
        data: {
          title: input.title,
          mode: input.mode,
          language: input.language,
        },
      })
      await tx.sessionParticipant.createMany({
        data: found.map((c) => ({
          sessionId: created.id,
          characterId: c.id,
          displayName: c.name,
        })),
      })
      await tx.sceneState.create({
        data: {
          sessionId: created.id,
          presentIds: found.map((c) => c.id),
        },
      })
      return tx.session.findUniqueOrThrow({
        where: { id: created.id },
        include: { participants: { include: { character: true } }, sceneState: true },
      })
    })

    res.status(201).json({ data: session })
  } catch (err) {
    if (err instanceof ZodError || (err instanceof Error && err.name === 'ZodError')) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err instanceof ZodError ? err.errors : (err as Error & { errors?: unknown[] }).errors ?? [],
      })
      return
    }
    console.error('Failed to create session:', err)
    res.status(500).json({ error: 'CREATE_FAILED', message: 'Could not create session' })
  }
})

// PATCH /api/sessions/:id
router.patch('/:id', async (req, res) => {
  const data = SessionUpdateSchema.parse(req.body)
  const session = await prisma.session.update({
    where: { id: req.params.id },
    data,
    include: select,
  })
  res.json({ data: session })
})

// DELETE /api/sessions/:id
router.delete('/:id', async (req, res) => {
  await prisma.session.delete({ where: { id: req.params.id } })
  res.status(204).send()
})

// POST /api/sessions/:id/participants
router.post('/:id/participants', async (req, res) => {
  const input = ParticipantCreateSchema.parse(req.body)

  const session = await prisma.session.findUnique({ where: { id: req.params.id } })
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
    return
  }

  const character = await prisma.character.findUnique({ where: { id: input.characterId } })
  if (!character) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Character not found' })
    return
  }

  try {
    const participant = await prisma.$transaction(async (tx) => {
      const created = await tx.sessionParticipant.create({
        data: {
          sessionId: session.id,
          characterId: character.id,
          displayName: input.displayName ?? character.name,
          knowledgeScope: input.knowledgeScope,
        },
        include: { character: true },
      })
      // Older sessions may predate scene-state creation. Normalize the full
      // scalar list before writing so stale or historical duplicates do not
      // accumulate when a participant is added again.
      const existingScene = await tx.sceneState.findUnique({
        where: { sessionId: session.id },
        select: { presentIds: true },
      })
      const presentIds = [...new Set([...(existingScene?.presentIds ?? []), character.id])]
      await tx.sceneState.upsert({
        where: { sessionId: session.id },
        create: { sessionId: session.id, presentIds },
        update: { presentIds },
      })
      return created
    })
    res.status(201).json({ data: participant })
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && err.code === 'P2002') {
      res.status(409).json({
        error: 'ALREADY_PARTICIPANT',
        message: 'That character is already in this session',
      })
      return
    }
    throw err
  }
})

// DELETE /api/sessions/:id/participants/:participantId
router.delete('/:id/participants/:participantId', async (req, res) => {
  const removed = await prisma.$transaction(async (tx) => {
    const participant = await tx.sessionParticipant.findFirst({
      where: { id: req.params.participantId, sessionId: req.params.id },
    })
    if (!participant) return false

    await tx.sessionParticipant.delete({ where: { id: participant.id } })
    const scene = await tx.sceneState.findUnique({ where: { sessionId: req.params.id } })
    if (scene) {
      await tx.sceneState.update({
        where: { sessionId: req.params.id },
        data: { presentIds: scene.presentIds.filter((id) => id !== participant.characterId) },
      })
    }
    return true
  })

  if (!removed) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Participant not found' })
    return
  }
  res.status(204).send()
})

// Keep message endpoints scoped under their owning session.
router.use('/:sessionId/messages', messages)

export default router
