import { asyncRouter } from '../lib/async-router'
import { prisma } from '../lib/prisma'
import { createConfiguredProvider, resolveProvider } from '../lib/providers'

const router = asyncRouter()

export const OPENROUTER_MODEL_OPTIONS = [
  { id: 'google/gemma-4-26b-a4b-it:free', name: 'Gemma 4 26B · Free', description: 'Recommended for story writing and roleplay' },
  { id: 'nvidia/nemotron-3.5-lightning:free', name: 'Nemotron 3.5 Lightning · Free', description: 'Fast responses and long context' },
  { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', name: 'Nemotron 3 Ultra · Free', description: 'Complex planning and reasoning' },
  { id: 'baidu/ernie-5.5-flash-preview:free', name: 'ERNIE 5.5 Flash Preview · Free', description: 'General writing and reasoning' },
  { id: 'openrouter/free', name: 'Auto-select free model', description: 'Let OpenRouter choose an eligible free model' },
] as const

async function healthOf(provider: ReturnType<typeof createConfiguredProvider>) {
  try {
    return await provider.health()
  } catch {
    return { status: 'unavailable' as const, reason: 'Provider health check failed.' }
  }
}

// GET /api/providers
router.get('/', async (_req, res) => {
  const rows = await prisma.providerConfig.findMany({
    orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
  })
  const configs = await Promise.all(rows.map(async (row) => ({
    ...row,
    model: row.model ?? (row.adapter.trim().toUpperCase() === 'OPENROUTER' ? process.env.OPENROUTER_MODEL?.trim() || null : null),
    modelOptions: row.adapter.trim().toUpperCase() === 'OPENROUTER' ? OPENROUTER_MODEL_OPTIONS : undefined,
    health: row.isEnabled
      ? await healthOf(createConfiguredProvider(row))
      : { status: 'unavailable' as const, reason: 'Provider is disabled.' },
  })))

  const active = await resolveProvider()
  res.json({
    data: {
      configs,
      active: {
        id: active.provider.id,
        name: active.provider.name,
        capabilities: active.provider.capabilities(),
        source: active.source,
        health: await healthOf(active.provider),
      },
    },
  })
})

// POST /api/providers/:id/default
router.post('/:id/default', async (req, res) => {
  const result = await prisma.$transaction(async (tx) => {
    const selected = await tx.providerConfig.findUnique({ where: { id: req.params.id } })
    if (!selected) return { kind: 'not_found' as const }
    if (!selected.isEnabled) return { kind: 'disabled' as const }

    await tx.providerConfig.updateMany({ where: { isDefault: true }, data: { isDefault: false } })
    const updated = await tx.providerConfig.update({
      where: { id: selected.id },
      data: { isDefault: true },
    })
    return { kind: 'updated' as const, provider: updated }
  })

  if (result.kind === 'not_found') {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Provider configuration not found.' })
    return
  }
  if (result.kind === 'disabled') {
    res.status(409).json({ error: 'PROVIDER_DISABLED', message: 'Enable the provider before making it the default.' })
    return
  }
  res.json({ data: result.provider })
})

// PATCH /api/providers/:id/model — only curated text-chat model IDs are accepted.
router.patch('/:id/model', async (req, res) => {
  const model = typeof req.body?.model === 'string' ? req.body.model : ''
  if (!OPENROUTER_MODEL_OPTIONS.some((option) => option.id === model)) {
    res.status(400).json({ error: 'INVALID_MODEL', message: 'Choose a supported model from the list.' })
    return
  }
  const selected = await prisma.providerConfig.findUnique({ where: { id: req.params.id } })
  if (!selected) {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Provider configuration not found.' })
    return
  }
  if (selected.adapter.trim().toUpperCase() !== 'OPENROUTER') {
    res.status(409).json({ error: 'WRONG_PROVIDER', message: 'Model selection is only available for OpenRouter.' })
    return
  }
  const updated = await prisma.providerConfig.update({ where: { id: selected.id }, data: { model } })
  res.json({ data: { id: updated.id, model: updated.model } })
})

// GET /api/providers/health
router.get('/health', async (_req, res) => {
  const active = await resolveProvider()
  res.json({
    data: {
      provider: { id: active.provider.id, name: active.provider.name, source: active.source },
      health: await healthOf(active.provider),
    },
  })
})

export default router
