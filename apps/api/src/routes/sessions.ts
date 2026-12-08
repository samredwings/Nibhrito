import { ZodError, z } from 'zod'
import { getIntimateSceneLadder, getNextIntimateScenePhase } from '@nibhrito/context-engine'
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
  participants: { orderBy: { sortOrder: 'asc' }, include: { character: { include: { visualProfile: true } } } },
  userCharacter: true,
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
    orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
  })
  res.json({ data: participants })
})

// GET /api/sessions/:id
router.get('/:id', async (req, res) => {
  const session = await prisma.session.findUnique({
    where: { id: req.params.id },
    include: {
      ...select,
      messages: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 101 },
      sceneState: { include: { transitions: { orderBy: { createdAt: 'asc' } }, runtimeEvents: { orderBy: { createdAt: 'asc' } } } },
    },
  })
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
    return
  }
  const hasMoreMessages = session.messages.length > 100
  const messages = session.messages.slice(0, 100).reverse()
  res.json({ data: { ...session, messages, hasMoreMessages } })
})

// POST /api/sessions
router.post('/', async (req, res) => {
  try {
    const input = SessionCreateSchema.parse(req.body)
    const characterIds = input.characterIds

    const foundRecords = await prisma.character.findMany({
      where: { id: { in: characterIds } },
      select: { id: true, name: true, greeting: true, isDefaultUser: true },
    })
    if (foundRecords.length !== characterIds.length) {
      const known = new Set(foundRecords.map((c) => c.id))
      res.status(400).json({
        error: 'UNKNOWN_CHARACTER',
        message: 'One or more characters do not exist',
        details: characterIds.filter((id) => !known.has(id)),
      })
      return
    }
    const foundById = new Map(foundRecords.map((character) => [character.id, character]))
    const found = characterIds.map((id) => foundById.get(id)!).filter(Boolean)
    const defaultUserInAssistantCast = found.find((character) => character.isDefaultUser)
    if (defaultUserInAssistantCast) {
      res.status(400).json({ error: 'USER_CHARACTER_ROLE', message: 'The default user character must be attached as userCharacterId, not as an AI-controlled cast member.' })
      return
    }

    if (input.userCharacterId) {
      const userCharacter = await prisma.character.findUnique({ where: { id: input.userCharacterId } })
      if (!userCharacter || !userCharacter.isDefaultUser) {
        res.status(400).json({ error: 'INVALID_USER_CHARACTER', message: 'Choose the saved default user character for the user role.' })
        return
      }
    }

    const orderedCharacters = characterIds.map((characterId) => found.find((character) => character.id === characterId)!)
    const session = await prisma.$transaction(async (tx) => {
      const created = await tx.session.create({
        data: {
          title: input.title,
          mode: input.mode,
          language: input.language,
          userCharacterId: input.userCharacterId,
          userCharacterName: input.userCharacterName,
        },
      })
      await tx.sessionParticipant.createMany({
        data: orderedCharacters.map((character) => ({
          sessionId: created.id,
          characterId: character.id,
          displayName: input.characterDisplayNames?.[characterIds.indexOf(character.id)] ?? character.name,
          sortOrder: characterIds.indexOf(character.id),
        })),
      })
      await tx.sceneState.create({
        data: {
          sessionId: created.id,
          presentIds: orderedCharacters.map((character) => character.id),
        },
      })

      // The first selected character opens the roleplay when its creator supplied a greeting.
      const openingCharacter = orderedCharacters[0]
      const openingParticipant = await tx.sessionParticipant.findUnique({
        where: { sessionId_characterId: { sessionId: created.id, characterId: openingCharacter.id } },
      })
      if (input.mode === 'CHARACTER_FIRST' && openingCharacter.greeting?.trim() && openingParticipant) {
        const openingMessage = openingCharacter.greeting
          .replace(/\{\{char\}\}/gi, openingCharacter.name)
          .replace(/\{\{user\}\}/gi, 'you')
        await tx.message.create({
          data: {
            sessionId: created.id,
            participantId: openingParticipant.id,
            role: 'ASSISTANT',
            content: openingMessage,
          },
        })
      }

      return tx.session.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          participants: {
            orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
            include: { character: true },
          },
          userCharacter: true,
          sceneState: true,
          messages: { orderBy: { createdAt: 'asc' } },
        },
      })
    })

    res.status(201).json({ data: session })
  } catch (err) {
    if (err instanceof ZodError || (err instanceof Error && err.name === 'ZodError')) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err instanceof ZodError ? err.issues : (err as Error & { errors?: unknown[] }).errors ?? [],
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
      const currentOrder = await tx.sessionParticipant.aggregate({
        where: { sessionId: session.id },
        _max: { sortOrder: true },
      })
      const created = await tx.sessionParticipant.create({
        data: {
          sessionId: session.id,
          characterId: character.id,
          displayName: input.displayName ?? character.name,
          knowledgeScope: input.knowledgeScope,
          sortOrder: (currentOrder._max.sortOrder ?? -1) + 1,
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

// F-11: fetch the persisted scene controls and transition audit.
router.get('/:id/intimate-scene', async (req, res) => {
  const session = await prisma.session.findUnique({
    where: { id: req.params.id },
    include: {
      sceneState: { include: { transitions: { orderBy: { createdAt: 'asc' } }, runtimeEvents: { orderBy: { createdAt: 'asc' } } } },
    },
  })
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
    return
  }
  res.json({ data: {
    sceneState: session.sceneState,
    transitions: session.sceneState?.transitions ?? [],
  } })
})

router.post('/:id/intimate-scene/runtime-events', async (req, res) => {
  const parsed = z.object({
    eventType: z.enum(['character-mood-change', 'relationship-shift', 'dialogue-trigger']),
    data: z.record(z.string(), z.unknown()).default({}),
  }).safeParse(req.body)
  if (!parsed.success || JSON.stringify(parsed.data?.data ?? {}).length > 4000) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Runtime events must use a supported type and contain at most 4 KB of data.' })
    return
  }

  const scene = await prisma.sceneState.findUnique({ where: { sessionId: req.params.id } })
  if (!scene) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Scene not found.' })
    return
  }
  if (!scene.intimateModeEnabled) {
    res.status(409).json({ error: 'SCENE_NOT_ACTIVE', message: 'Runtime events require an active scene.' })
    return
  }

  const event = await prisma.sceneRuntimeEvent.create({
    data: { sceneStateId: scene.id, eventType: parsed.data.eventType, data: parsed.data.data as object },
  })
  res.status(201).json({ data: event })
})

const sceneStartSchema = z.object({
  intensity: z.number().int().min(1).max(10),
  situation: z.string().trim().min(1).max(2000),
})

router.post('/:id/intimate-scene/start', async (req, res) => {
  const parsed = sceneStartSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Provide a situation and choose an intensity from 1 to 10.' })
    return
  }
  const session = await prisma.session.findUnique({
    where: { id: req.params.id },
    include: {
      participants: { select: { characterId: true } },
      sceneState: true,
    },
  })
  if (!session) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
    return
  }

  const result = await prisma.$transaction(async (tx) => {
    const sceneState = await tx.sceneState.upsert({
      where: { sessionId: session.id },
      create: {
        sessionId: session.id,
        presentIds: session.participants.map(({ characterId }) => characterId),
        phase: 'INTRO', intensity: parsed.data.intensity,
        intimateModeEnabled: true,
        completedAt: null, situation: parsed.data.situation,
      },
      update: {
        phase: 'INTRO', intensity: parsed.data.intensity,
        intimateModeEnabled: true,
        completedAt: null, situation: parsed.data.situation,
      },
    })
    await tx.sceneTransition.create({
      data: { sceneStateId: sceneState.id, action: 'START', fromPhase: null, toPhase: 'INTRO', intensity: parsed.data.intensity },
    })
    return tx.sceneState.findUniqueOrThrow({
      where: { id: sceneState.id },
      include: { transitions: { orderBy: { createdAt: 'asc' } } },
    })
  })
  res.status(201).json({ data: { sceneState: result, transitions: result.transitions } })
})

router.patch('/:id/intimate-scene/intensity', async (req, res) => {
  const parsed = z.object({ intensity: z.number().int().min(1).max(10) }).safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Intensity must be an integer from 1 to 10.' })
    return
  }
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.sceneState.findUnique({ where: { sessionId: req.params.id } })
    if (!current) return { error: 'NOT_FOUND' as const }
    if (!current.intimateModeEnabled) return { error: 'SCENE_NOT_ACTIVE' as const }
    let ladder
    try { ladder = getIntimateSceneLadder(parsed.data.intensity) } catch { return { error: 'VALIDATION_ERROR' as const } }
    if (!ladder.includes(current.phase as 'INTRO' | 'BUILD' | 'INTIMATE' | 'CLIMAX' | 'AFTERCARE')) return { error: 'INTENSITY_CONFLICT' as const }
    const updated = await tx.sceneState.updateMany({ where: { id: current.id, phase: current.phase, intensity: current.intensity, intimateModeEnabled: true }, data: { intensity: parsed.data.intensity } })
    if (updated.count !== 1) return { error: 'SCENE_CONFLICT' as const }
    await tx.sceneTransition.create({ data: { sceneStateId: current.id, action: 'INTENSITY', fromPhase: current.phase, toPhase: current.phase, intensity: parsed.data.intensity } })
    return { state: await tx.sceneState.findUniqueOrThrow({ where: { id: current.id }, include: { transitions: { orderBy: { createdAt: 'asc' } } } }) }
  })
  if ('error' in result) {
    const status = result.error === 'NOT_FOUND' ? 404 : result.error === 'VALIDATION_ERROR' ? 400 : result.error === 'SCENE_NOT_ACTIVE' || result.error === 'SCENE_CONFLICT' ? 409 : 422
    res.status(status).json({ error: result.error, message: result.error === 'INTENSITY_CONFLICT' ? 'Finish or move to aftercare before lowering intensity below the current phase.' : 'The scene intensity could not be updated.' })
    return
  }
  res.json({ data: { sceneState: result.state, transitions: result.state.transitions } })
})

router.post('/:id/intimate-scene/advance', async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.sceneState.findUnique({ where: { sessionId: req.params.id } })
    if (!current) return { error: 'NOT_FOUND' as const }
    if (!current.intimateModeEnabled) return { error: 'SCENE_NOT_ACTIVE' as const }
    let next
    try { next = getNextIntimateScenePhase(current.phase as 'INTRO' | 'BUILD' | 'INTIMATE' | 'CLIMAX' | 'AFTERCARE', current.intensity) }
    catch { return { error: 'INVALID_SCENE_STATE' as const } }
    if (!next) return { error: 'SCENE_COMPLETE' as const }
    const updated = await tx.sceneState.updateMany({ where: { id: current.id, phase: current.phase, intensity: current.intensity, intimateModeEnabled: true }, data: { phase: next } })
    if (updated.count !== 1) return { error: 'SCENE_CONFLICT' as const }
    await tx.sceneTransition.create({ data: { sceneStateId: current.id, action: 'ADVANCE', fromPhase: current.phase, toPhase: next, intensity: current.intensity } })
    return { state: await tx.sceneState.findUniqueOrThrow({ where: { id: current.id }, include: { transitions: { orderBy: { createdAt: 'asc' } } } }) }
  })
  if ('error' in result) {
    res.status(result.error === 'NOT_FOUND' ? 404 : 409).json({ error: result.error, message: 'The scene cannot advance from its current state.' })
    return
  }
  res.json({ data: { sceneState: result.state, transitions: result.state.transitions } })
})

router.post('/:id/intimate-scene/aftercare', async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.sceneState.findUnique({ where: { sessionId: req.params.id } })
    if (!current) return { error: 'NOT_FOUND' as const }
    if (!current.intimateModeEnabled) return { error: 'SCENE_NOT_ACTIVE' as const }
    const updated = await tx.sceneState.updateMany({ where: { id: current.id, phase: current.phase, intensity: current.intensity, intimateModeEnabled: true }, data: { phase: 'AFTERCARE' } })
    if (updated.count !== 1) return { error: 'SCENE_CONFLICT' as const }
    await tx.sceneTransition.create({ data: { sceneStateId: current.id, action: 'AFTERCARE', fromPhase: current.phase, toPhase: 'AFTERCARE', intensity: current.intensity } })
    return { state: await tx.sceneState.findUniqueOrThrow({ where: { id: current.id }, include: { transitions: { orderBy: { createdAt: 'asc' } } } }) }
  })
  if ('error' in result) {
    res.status(result.error === 'NOT_FOUND' ? 404 : 409).json({ error: result.error, message: 'No active scene is available for aftercare.' })
    return
  }
  res.json({ data: { sceneState: result.state, transitions: result.state.transitions } })
})

router.post('/:id/intimate-scene/complete', async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.sceneState.findUnique({ where: { sessionId: req.params.id } })
    if (!current) return { error: 'NOT_FOUND' as const }
    if (!current.intimateModeEnabled) return { error: 'SCENE_NOT_ACTIVE' as const }
    const updated = await tx.sceneState.updateMany({ where: { id: current.id, phase: current.phase, intensity: current.intensity, intimateModeEnabled: true }, data: { phase: 'AFTERCARE', intimateModeEnabled: false, completedAt: new Date() } })
    if (updated.count !== 1) return { error: 'SCENE_CONFLICT' as const }
    await tx.sceneTransition.create({ data: { sceneStateId: current.id, action: 'COMPLETE', fromPhase: current.phase, toPhase: 'AFTERCARE', intensity: current.intensity } })
    return { state: await tx.sceneState.findUniqueOrThrow({ where: { id: current.id }, include: { transitions: { orderBy: { createdAt: 'asc' } } } }) }
  })
  if ('error' in result) {
    res.status(result.error === 'NOT_FOUND' ? 404 : 409).json({ error: result.error, message: 'No active scene is available to complete.' })
    return
  }
  res.json({ data: { sceneState: result.state, transitions: result.state.transitions } })
})

// Keep message endpoints scoped under their owning session.
router.use('/:sessionId/messages', messages)

export default router
