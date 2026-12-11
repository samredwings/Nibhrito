import { asyncRouter } from '../lib/async-router'
import { StoryCastPreviewSchema } from '@nibhrito/contracts'
import { resolveProvider } from '../lib/providers'
import { requiresExternalProcessingConsent } from '../lib/external-processing-consent'
import { buildDevelopmentStoryCast, buildStoryCastExtractionInput, parseStoryCastResponse } from '../lib/story-cast'

const router = asyncRouter()

// POST /api/stories/cast - preview story characters before attaching saved profiles.
router.post('/cast', async (req, res) => {
  const input = StoryCastPreviewSchema.safeParse(req.body)
  if (!input.success) {
    res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Provide a story or generation brief to identify its characters.', details: input.error.issues })
    return
  }

  const resolution = await resolveProvider()
  if (requiresExternalProcessingConsent(resolution.dataLeftDevice, input.data.allowExternalProcessing)) {
    res.status(428).json({
      error: 'EXTERNAL_PROCESSING_CONFIRMATION_REQUIRED',
      message: 'This story content would be processed outside this device. Allow off-device processing to continue, or use a configured on-device provider.',
    })
    return
  }
  if (resolution.provider.id === 'fake') {
    res.json({ data: { characters: buildDevelopmentStoryCast(input.data), provider: 'development-fallback' } })
    return
  }

  const generation = buildStoryCastExtractionInput(input.data)
  const output: string[] = []
  let providerError: { code: string; message: string; retryable: boolean } | null = null

  for await (const event of resolution.provider.generate({
    model: resolution.model,
    systemPrompt: generation.systemPrompt,
    messages: generation.messages,
    temperature: generation.temperature,
    maxTokens: generation.maxTokens,
  })) {
    if (event.type === 'delta' && event.text) output.push(event.text)
    if (event.type === 'error' && event.error) {
      providerError = event.error
      break
    }
  }

  if (providerError) {
    res.status(503).json({ error: providerError.code, message: providerError.message, retryable: providerError.retryable })
    return
  }

  try {
    const characters = parseStoryCastResponse(output.join(''))
    res.json({ data: { characters, provider: resolution.provider.id } })
  } catch (error) {
    res.status(502).json({
      error: 'STORY_CAST_EXTRACTION_FAILED',
      message: error instanceof Error ? error.message : 'Could not identify the story characters.',
      retryable: true,
    })
  }
})

export default router
