import { asyncRouter } from '../lib/async-router'
import { prisma } from '../lib/prisma'
import { ports } from '../lib/ports'
import { assembleContext, compactSummary } from '@nibhrito/context-engine'
import { memoryRetriever } from '../services/memory-retriever'
import { SendMessageSchema } from '@nibhrito/contracts'
import type { ScenePhase, SceneState } from '@nibhrito/contracts'
import { ZodError } from 'zod'

const router = asyncRouter({ mergeParams: true })
const SUMMARY_MESSAGE_THRESHOLD = 24
const SUMMARY_RECENT_WINDOW = 12
const SUMMARY_MAX_LENGTH = 4000

function isScenePhase(value: string): value is ScenePhase {
  return value === 'INTRO' || value === 'BUILD' || value === 'INTIMATE' || value === 'CLIMAX' || value === 'AFTERCARE'
}

function mapSceneState(scene: { id: string; sessionId: string; location: string | null; timeOfDay: string | null; phase: string; intensity: number; presentIds: string[] } | null): SceneState | null {
  if (!scene) return null
  return { ...scene, phase: isScenePhase(scene.phase) ? scene.phase : 'INTRO' }
}

// GET /api/sessions/:sessionId/messages
router.get('/', async (req, res) => {
  try {
    const messages = await prisma.message.findMany({
      where: { sessionId: req.params.sessionId },
      orderBy: { createdAt: 'asc' },
    })
    res.json({ data: messages })
  } catch (err) {
    console.error('Failed to fetch messages:', err)
    res.status(500).json({ error: 'FETCH_FAILED', message: 'Could not fetch messages' })
  }
})

// POST /api/sessions/:sessionId/messages
router.post('/', async (req, res) => {
  try {
    const input = SendMessageSchema.parse({
      ...req.body,
      sessionId: req.params.sessionId,
    })

    // Fetch session with participants and character
    const session = await prisma.session.findUnique({
      where: { id: input.sessionId },
      include: {
        participants: { include: { character: true } },
        sceneState: true,
      },
    })

    if (!session) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' })
      return
    }

    // Determine target character (first participant if not specified)
    const targetParticipant = input.participantId
      ? session.participants.find((p) => p.id === input.participantId)
      : session.participants[0]

    if (!targetParticipant) {
      res.status(400).json({ error: 'NO_PARTICIPANT', message: 'No valid participant found' })
      return
    }

    const character = targetParticipant.character

    // Save user message
    const userMessage = await prisma.message.create({
      data: {
        sessionId: input.sessionId,
        role: 'USER',
        content: input.content,
      },
    })

    // Fetch recent messages (last 12)
    const recentMessages = await prisma.message.findMany({
      where: { sessionId: input.sessionId },
      orderBy: { createdAt: 'desc' },
      take: 12,
    })

    const orderedMessages = recentMessages.reverse().map((m) => ({
      role: m.role,
      content: m.content,
      participantName: m.participantId
        ? session.participants.find((p) => p.id === m.participantId)?.displayName
        : undefined,
    }))

    const sessionMessageCount = await prisma.message.count({ where: { sessionId: input.sessionId } })

    // Keep the inexpensive scope query for short chats. Long chats additionally rank
    // approved memories by embedding similarity to the current user message.
    const memoryCandidates = await prisma.memory.findMany({
      where: {
        OR: [
          { characterId: character.id },
          { sessionId: input.sessionId },
          { scope: 'GLOBAL' },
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
        // Keep chat available if a remote embedding endpoint or optional local model is offline.
        console.error('Memory embedding retrieval failed; falling back to scoped memory query:', embeddingError)
      }
    }

    const allLoreEntries = await prisma.lorebookEntry.findMany({ where: { isEnabled: true } })
    const { triggerLorebook } = await import('@nibhrito/context-engine')
    const triggeredLoreEntries = triggerLorebook(allLoreEntries, input.content, 5)
    const loreEntries = triggeredLoreEntries.map((t) => t.entry)

    // Assemble context
    const contextBundle = assembleContext({
      character: {
        id: character.id,
        name: character.name,
        personality: character.personality,
        backstory: character.backstory,
        voiceStyle: character.voiceStyle,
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
      recentMessages: orderedMessages,
      memories,
      loreEntries,
      triggeredLoreEntries,
      corpusChunks: [], // TODO: implement corpus retrieval
      userMessage: input.content,
      intensity: input.intensity ?? 5,
      tokenBudget: 4000,
    })

    // Build prompt from context
    const systemPrompt = contextBundle.blocks
      .filter((b) => b.slot !== 'USER_MESSAGE')
      .map((b) => b.text)
      .join('\n\n')

    const startTime = Date.now()

    // Generate response
    const generationController = new AbortController()
    const abortIncompleteRequest = () => {
      if (!req.complete) generationController.abort()
    }
    const abortDisconnectedResponse = () => {
      if (!res.writableEnded) generationController.abort()
    }
    req.on('close', abortIncompleteRequest)
    res.on('close', abortDisconnectedResponse)

    const stream = ports.provider.generate(
      {
        model: 'default',
        systemPrompt,
        messages: [{ role: 'user', content: input.content }],
        temperature: 0.7,
        maxTokens: 1024,
      },
      generationController.signal
    )

    // Stream provider output directly to the browser using Server-Sent Events.
    res.status(200)
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.flushHeaders?.()

    let assistantContent = ''
    let errorOccurred: { code: string; message: string; retryable: boolean } | null = null
    let streamClosed = false

    function sendSse(data: unknown) {
      if (streamClosed || res.writableEnded || res.destroyed) return
      res.write(`data: ${JSON.stringify(data)}\\n\\n`)
    }

    for await (const event of stream) {
      if (generationController.signal.aborted || res.destroyed) break
      if (event.type === 'delta' && event.text) {
        assistantContent += event.text
        sendSse({ type: 'delta', text: event.text })
      } else if (event.type === 'error' && event.error) {
        errorOccurred = event.error
        sendSse({ type: 'error', error: event.error })
        break
      }
    }

    const latencyMs = Date.now() - startTime
    req.off('close', abortIncompleteRequest)
    res.off('close', abortDisconnectedResponse)

    if (generationController.signal.aborted || res.destroyed) {
      streamClosed = true
      return
    }

    if (errorOccurred) {
      res.end()
      streamClosed = true
      return
    }

    // Save assistant message only after generation completes successfully.
    const assistantMessage = await prisma.message.create({
      data: {
        sessionId: input.sessionId,
        participantId: targetParticipant.id,
        role: 'ASSISTANT',
        content: assistantContent,
        provider: ports.provider.id,
        model: 'default',
        latencyMs,
      },
    })

    // Recompute the deterministic rolling summary once a session grows beyond the recent-turn window.
    try {
      const messageCount = await prisma.message.count({ where: { sessionId: input.sessionId } })
      if (messageCount > SUMMARY_MESSAGE_THRESHOLD) {
        const olderMessages = await prisma.message.findMany({
          where: { sessionId: input.sessionId },
          orderBy: { createdAt: 'asc' },
          take: messageCount - SUMMARY_RECENT_WINDOW,
        })
        const summary = compactSummary({
          messagesToSummarize: olderMessages.map((message) => ({ role: message.role, content: message.content })),
          maxLength: SUMMARY_MAX_LENGTH,
        })
        await prisma.session.update({ where: { id: input.sessionId }, data: { summary: summary.summary } })
      }
    } catch (summaryError) {
      console.error('Failed to update rolling session summary:', summaryError)
    }

    sendSse({
      type: 'done',
      data: {
        userMessage,
        assistantMessage,
        meta: {
          provider: ports.provider.id,
          model: 'default',
          latencyMs,
          dataLeftDevice: ports.provider.id !== 'fake',
          injectedMemoryIds: contextBundle.blocks
            .find((b) => b.slot === 'MEMORIES')
            ?.sourceIds ?? [],
          injectedLoreIds: [...new Set(
            contextBundle.blocks
              .flatMap((block) => block.sourceIds)
              .filter((id) => triggeredLoreEntries.some((item) => item.entry.id === id))
          )],
        },
      },
    })

    res.end()
    streamClosed = true
  } catch (err) {
    // Once SSE headers are sent, finish the stream rather than attempting a JSON response.
    if (res.headersSent) {
      console.error('Message stream failed:', err)
      if (!res.writableEnded) res.end()
      return
    }
    if (err instanceof ZodError || (err instanceof Error && err.name === 'ZodError')) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid request data', details: err instanceof ZodError ? err.errors : (err as Error & { errors?: unknown[] }).errors ?? [] })
      return
    }
    console.error('Failed to send message:', err)
    res.status(500).json({ error: 'SEND_FAILED', message: 'Could not send message' })
  }
})

export default router