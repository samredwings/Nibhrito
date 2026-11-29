import { asyncRouter } from '../lib/async-router'
import { prisma } from '../lib/prisma'
import { createConfiguredProvider, resolveProvider } from '../lib/providers'

const router = asyncRouter()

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
