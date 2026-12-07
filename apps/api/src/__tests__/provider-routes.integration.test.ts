import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'

const app = createApp()
const enabled = Boolean(process.env.DATABASE_URL)
const suffix = `provider-${Date.now()}`

describe.skipIf(!enabled)('provider configuration integration', () => {
  let providerId: string | undefined
  let disabledProviderId: string | undefined
  let previousDefaultIds: string[] = []

  beforeAll(async () => {
    const previousDefaults = await prisma.providerConfig.findMany({
      where: { isDefault: true },
      select: { id: true },
    })
    previousDefaultIds = previousDefaults.map((row) => row.id)
  })

  afterAll(async () => {
    await prisma.$transaction(async (tx) => {
      await tx.providerConfig.deleteMany({ where: { name: { startsWith: suffix } } })
      await tx.providerConfig.updateMany({ where: { isDefault: true }, data: { isDefault: false } })
      if (previousDefaultIds.length > 0) {
        await tx.providerConfig.updateMany({
          where: { id: { in: previousDefaultIds } },
          data: { isDefault: true },
        })
      }
    })
    await prisma.$disconnect()
  })

  it('sets one enabled provider as default and reports unavailable adapters without throwing', async () => {
    const configured = await prisma.providerConfig.create({
      data: { name: `${suffix}-gguf`, adapter: 'GGUF', isEnabled: true },
    })
    providerId = configured.id
    const disabled = await prisma.providerConfig.create({
      data: { name: `${suffix}-disabled`, adapter: 'GGUF', isEnabled: false },
    })
    disabledProviderId = disabled.id

    await request(app)
      .post(`/api/providers/${disabledProviderId}/default`)
      .expect(409)

    const selected = await request(app)
      .post(`/api/providers/${providerId}/default`)
      .expect(200)
    expect(selected.body.data).toMatchObject({ id: providerId, isDefault: true })

    const listing = await request(app).get('/api/providers').expect(200)
    const row = listing.body.data.configs.find((config: { id: string }) => config.id === providerId)
    expect(row.isDefault).toBe(true)
    expect(row.health).toMatchObject({ status: 'unavailable' })

    const openrouter = await prisma.providerConfig.create({
      data: { name: `${suffix}-openrouter`, adapter: 'OPENROUTER', isEnabled: true },
    })
    const modelSelection = await request(app)
      .patch(`/api/providers/${openrouter.id}/model`)
      .send({ model: 'google/gemma-4-26b-a4b-it:free' })
      .expect(200)
    expect(modelSelection.body.data).toMatchObject({ id: openrouter.id, model: 'google/gemma-4-26b-a4b-it:free' })

    await request(app)
      .patch(`/api/providers/${openrouter.id}/model`)
      .send({ model: 'not/a-supported-model' })
      .expect(400)

    const health = await request(app).get('/api/providers/health').expect(200)
    expect(health.body.data).toMatchObject({
      provider: { id: 'fake', source: 'fake' },
      health: { status: 'healthy' },
    })
  })
})
