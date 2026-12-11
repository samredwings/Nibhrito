import { asyncRouter } from '../lib/async-router'
import { prisma } from '../lib/prisma'
import { resolveProvider } from '../lib/providers'
import { assembleContext } from '@nibhrito/context-engine'
import { memoryRetriever } from '../services/memory-retriever'
import { refreshSummary } from '../lib/summarize'
import { SendMessageSchema } from '@nibhrito/contracts'
import type { ScenePhase, SceneState } from '@nibhrito/contracts'
import { ZodError } from 'zod'
import { openSse, type SseChannel } from '../lib/sse'
import { requiresExternalProcessingConsent } from '../lib/external-processing-consent'

const router = asyncRouter({ mergeParams: true })
const SSE_HEARTBEAT_MS = 15_000
const GENERATION_TIMEOUT_MS = 120_000

function isScenePhase(value: string): value is ScenePhase {
  return value === 'INTRO' || value === 'BUILD' || value === 'INTIMATE' || value === 'CLIMAX' || value === 'AFTERCARE'
}

function mapSceneState(scene: { id: string; sessionId: string; location: string | null; timeOfDay: string | null; phase: string; intensity: number; presentIds: string[]; intimateModeEnabled: boolean; situation: string | null } | null): SceneState | null {
  if (!scene) return null
  return { ...scene, phase: isScenePhase(scene.phase) ? scene.phase : 'INTRO' }
}

// GET /api/sessions/:sessionId/messages
router.get('/', async (req, res) => {
  try {
    const sessionId = (req.params as { sessionId: string }).sessionId
    const limit = Math.min(200, Math.max(1, Number.parseInt(String(req.query.limit ?? '100'), 10) || 100))
    const beforeId = typeof req.query.before === 'string' ? req.query.before : undefined
    const before = beforeId
      ? await prisma.message.findFirst({ where: { id: beforeId, sessionId }, select: { id: true, createdAt: true } })
      : null
    if (beforeId && !before) {
      res.status(400).json({ error: 'INVALID_CURSOR', message: 'The message cursor does not belong to this session.' })
      return
    }
    const rows = await prisma.message.findMany({
      where: {
        sessionId,
        ...(before ? { OR: [
          { createdAt: { lt: before.createdAt } },
          { createdAt: before.createdAt, id: { lt: before.id } },
        ] } : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
    })
    const hasMore = rows.length > limit
    const page = rows.slice(0, limit)
    res.json({ data: page.reverse(), nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null })
  } catch (err) {
    console.error('Failed to fetch messages:', err)
    res.status(500).json({ error: 'FETCH_FAILED', message: 'Could not fetch messages' })
  }
})

// POST /api/sessions/:sessionId/messages
router.post('/', async (req, res) => {
  let channel: SseChannel | null = null
  let heartbeat: NodeJS.Timeout | undefined
  let generationController: AbortController | undefined
  let generationTimeout: NodeJS.Timeout | undefined
  let listenersAttached = false

  const abortIncompleteRequest = () => {
    if (!req.complete) generationController?.abort()
  }
  const abortDisconnectedResponse = () => {
    if (!res.writableEnded) generationController?.abort()
  }

  try {
    const input = SendMessageSchema.parse({
      ...req.body,
      sessionId: (req.params as { sessionId: string }).sessionId,
    })
    const wantsStream = (req.get('accept') ?? '').includes('text/event-stream')

    const session = await prisma.session.findUnique({
      where: { id: input.sessionId },
      include: {
        participants: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }], include: { character: true } },
        sceneState: true,
        userCharacter: true,
      },
    })

    if (!session) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
      return
    }

    const targetParticipant = input.participantId
      ? session.participants.find((participant) => participant.id === input.participantId)
      : session.participants[0]

    if (!targetParticipant) {
      res.status(400).json({ error: 'NO_PARTICIPANT', message: 'No valid participant found' })
      return
    }

    const character = targetParticipant.character
    const providerResolution = await resolveProvider(input.providerId)
    if (requiresExternalProcessingConsent(providerResolution.dataLeftDevice, input.allowExternalProcessing)) {
      res.status(428).json({ error: 'EXTERNAL_PROCESSING_CONFIRMATION_REQUIRED', message: 'This provider sends your message and conversation context outside this device. Enable off-device processing consent to continue, or use a configured on-device provider.' })
      return
    }
    const provider = providerResolution.provider

    // Persist the user's validated turn before generation. A failed or disconnected
    // generation must never create an assistant row for content that was not produced.
    const userMessage = await prisma.message.create({
      data: {
        sessionId: input.sessionId,
        role: 'USER',
        content: input.content,
      },
    })

    // Newest rows first, then restore chronological order for context assembly.
    const recentMessages = await prisma.message.findMany({
      where: { sessionId: input.sessionId },
      orderBy: { createdAt: 'desc' },
      take: 12,
    })
    const orderedMessages = recentMessages.reverse().map((message) => ({
      role: message.role,
      content: message.content,
      participantName: message.participantId
        ? session.participants.find((participant) => participant.id === message.participantId)?.displayName
        : undefined,
    }))

    const sessionMessageCount = await prisma.message.count({ where: { sessionId: input.sessionId } })
    const memoryCandidates = await prisma.memory.findMany({
      where: {
        isApproved: true,
        OR: targetParticipant.knowledgeScope === 'SESSION_ONLY'
          ? [{ scope: 'SESSION', sessionId: session.id }]
          : [
            { scope: 'GLOBAL' },
            { scope: 'CHARACTER', characterId: character.id },
            { scope: 'SESSION', sessionId: session.id },
          ],
      },
    })

    let memories = memoryCandidates
    if (sessionMessageCount > 20) {
      try {
        const rankedMemories = await memoryRetriever.retrieve(input.content, memoryCandidates, 8)
        memories = rankedMemories
          .map(({ memory }) => memoryCandidates.find((candidate) => candidate.id === memory.id))
          .filter((memory): memory is (typeof memoryCandidates)[number] => memory !== undefined)
      } catch (embeddingError) {
        console.error('Memory embedding retrieval failed; falling back to scoped memory query:', embeddingError)
      }
    }

    // Only GLOBAL is currently modeled. Never inject unsupported session or
    // character scopes as if their scope had been enforced.
    const allLoreEntries = await prisma.lorebookEntry.findMany({ where: { isEnabled: true, scope: 'GLOBAL' } })
    const { triggerLorebook } = await import('@nibhrito/context-engine')
    const triggeredLoreEntries = triggerLorebook(
      allLoreEntries,
      orderedMessages,
      { maxResults: 5, matchMode: 'full-word', messageCount: sessionMessageCount }
    )
    const loreEntries = triggeredLoreEntries.map((triggered) => triggered.entry)

    const contextBundle = assembleContext({
      character: {
        id: character.id,
        name: character.name,
        title: character.title,
        description: character.description,
        age: character.age,
        gender: character.gender,
        pronouns: character.pronouns,
        species: character.species,
        occupation: character.occupation,
        appearance: character.appearance,
        personality: character.personality,
        backstory: character.backstory,
        scenario: character.scenario,
        greeting: character.greeting,
        exampleDialogue: character.exampleDialogue,
        keyMemories: character.keyMemories,
        tags: character.tags,
        voiceStyle: character.voiceStyle,
        roleplayInstructions: character.roleplayInstructions,
        language: character.language,
      },
      session: {
        id: session.id,
        title: session.title,
        mode: session.mode,
        summary: session.summary,
      },
      sceneState: mapSceneState(session.sceneState),
      participants: session.participants,
      userCharacter: session.userCharacter ? {
        id: session.userCharacter.id,
        name: session.userCharacter.name,
        displayName: session.userCharacterName,
        age: session.userCharacter.age,
        gender: session.userCharacter.gender,
        personality: session.userCharacter.personality,
        backstory: session.userCharacter.backstory,
        voiceStyle: session.userCharacter.voiceStyle,
        roleplayInstructions: session.userCharacter.roleplayInstructions,
      } : null,
      cast: session.participants.map((participant) => ({
        id: participant.character.id,
        name: participant.character.name,
        displayName: participant.displayName,
        title: participant.character.title,
        description: participant.character.description,
        age: participant.character.age,
        gender: participant.character.gender,
        pronouns: participant.character.pronouns,
        species: participant.character.species,
        occupation: participant.character.occupation,
        appearance: participant.character.appearance,
        personality: participant.character.personality,
        backstory: participant.character.backstory,
        scenario: participant.character.scenario,
        greeting: participant.character.greeting,
        exampleDialogue: participant.character.exampleDialogue,
        keyMemories: participant.character.keyMemories,
        tags: participant.character.tags,
        voiceStyle: participant.character.voiceStyle,
        roleplayInstructions: participant.character.roleplayInstructions,
        language: participant.character.language,
      })),
      recentMessages: orderedMessages,
      memories,
      loreEntries,
      triggeredLoreEntries,
      corpusChunks: (input.corpusChunks ?? []).map((chunk, index) => ({
        id: chunk.id,
        documentId: chunk.id,
        content: chunk.content,
        index,
        metadata: { source: 'client-supplied-local-corpus' },
      })),
      userMessage: input.content,
      intensity: session.sceneState?.intensity ?? 5,
      tokenBudget: 4000,
    })

    const systemPrompt = contextBundle.blocks
      .filter((block) => block.slot !== 'USER_MESSAGE')
      .map((block) => block.text)
      .join('\n\n')

    generationController = new AbortController()
    generationTimeout = setTimeout(() => generationController?.abort(new Error('Generation timed out')), GENERATION_TIMEOUT_MS)
    generationTimeout.unref?.()
    req.on('close', abortIncompleteRequest)
    res.on('close', abortDisconnectedResponse)
    listenersAttached = true

    if (wantsStream) {
      channel = openSse(res)
      heartbeat = setInterval(() => channel?.heartbeat(), SSE_HEARTBEAT_MS)
      heartbeat.unref?.()
    }

    const startedAt = Date.now()
    const stream = provider.generate(
      {
        model: providerResolution.model,
        systemPrompt,
        messages: [{ role: 'user', content: input.content }],
        temperature: 0.7,
        maxTokens: 1024,
      },
      generationController.signal
    )

    let assistantContent = ''
    let providerError: { code: string; message: string; retryable: boolean } | null = null

    for await (const event of stream) {
      if (generationController.signal.aborted || res.destroyed) break
      if (event.type === 'delta' && event.text) {
        assistantContent += event.text
        channel?.send('token', { type: 'delta', text: event.text })
      } else if (event.type === 'error' && event.error) {
        providerError = event.error
        break
      }
    }

    const latencyMs = Date.now() - startedAt
    if (generationController.signal.aborted || res.destroyed) return

    if (providerError || assistantContent.trim().length === 0) {
      const failure = providerError ?? {
        code: 'INTERNAL',
        message: 'The model returned an empty reply',
        retryable: true,
      }
      const errorPayload = { type: 'error', error: failure, userMessageId: userMessage.id }
      if (channel) {
        channel.send('error', errorPayload)
        channel.close()
      } else {
        res.status(503).json({
          error: failure.code,
          message: failure.message,
          retryable: failure.retryable,
          data: { userMessage },
        })
      }
      return
    }

    const assistantMessage = await prisma.message.create({
      data: {
        sessionId: input.sessionId,
        participantId: targetParticipant.id,
        role: 'ASSISTANT',
        content: assistantContent,
        provider: provider.id,
        model: providerResolution.model,
        latencyMs,
      },
    })

    const payload = {
      userMessage,
      assistantMessage,
      meta: {
        provider: provider.id,
        providerName: provider.name,
        providerSource: providerResolution.source,
        model: providerResolution.model,
        latencyMs,
        dataLeftDevice: providerResolution.dataLeftDevice,
        injectedMemoryIds: contextBundle.blocks.find((block) => block.slot === 'MEMORIES')?.sourceIds ?? [],
        injectedLoreIds: [...new Set(
          contextBundle.blocks
            .flatMap((block) => block.sourceIds)
            .filter((id) => triggeredLoreEntries.some((item) => item.entry.id === id))
        )],
      },
    }

    if (channel) {
      channel.send('done', { type: 'done', data: payload })
      channel.close()
    } else {
      res.status(201).json({ data: payload })
    }

    void refreshSummary(input.sessionId).catch((summaryError: unknown) => {
      console.error('summary refresh failed:', summaryError instanceof Error ? summaryError.message : summaryError)
    })
  } catch (err) {
    if (channel?.open) {
      channel.send('error', {
        type: 'error',
        error: { code: 'INTERNAL', message: 'Could not complete the response', retryable: true },
      })
      channel.close()
      return
    }
    if (res.headersSent) {
      if (!res.writableEnded) res.end()
      return
    }
    if (err instanceof ZodError || (err instanceof Error && err.name === 'ZodError')) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err instanceof ZodError ? err.issues : (err as Error & { errors?: unknown[] }).errors ?? [],
      })
      return
    }
    console.error('Failed to send message:', err)
    res.status(500).json({ error: 'SEND_FAILED', message: 'Could not send message' })
  } finally {
    if (heartbeat) clearInterval(heartbeat)
    if (generationTimeout) clearTimeout(generationTimeout)
    if (listenersAttached) {
      req.off('close', abortIncompleteRequest)
      res.off('close', abortDisconnectedResponse)
    }
  }
})

export default router
