import { afterAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { StoryCastPreviewSchema } from '@nibhrito/contracts'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'
import { requiresExternalProcessingConsent } from '../lib/external-processing-consent'

const app = createApp()

afterAll(async () => {
  await prisma.$disconnect()
})

describe('external processing consent', () => {
  it('fails closed when a remote provider has no explicit consent', () => {
    expect(requiresExternalProcessingConsent(true, undefined)).toBe(true)
    expect(requiresExternalProcessingConsent(true, false)).toBe(true)
    expect(requiresExternalProcessingConsent(true, true)).toBe(false)
  })

  it('does not require cloud consent for a confirmed local provider', () => {
    expect(requiresExternalProcessingConsent(false, undefined)).toBe(false)
    expect(requiresExternalProcessingConsent(false, false)).toBe(false)
  })

  it('defaults both generated and imported story previews to no external-processing consent', () => {
    const generated = StoryCastPreviewSchema.parse({
      mode: 'GENERATE',
      title: 'A story',
    })
    const imported = StoryCastPreviewSchema.parse({
      mode: 'IMPORT',
      title: 'An imported story',
      storyText: 'The beginning of the story.',
    })

    expect(generated.allowExternalProcessing).toBe(false)
    expect(imported.allowExternalProcessing).toBe(false)
  })

  it.each([
    ['missing', undefined],
    ['false', false],
  ])('does not store a chat message when cloud consent is %s', async (_label, allowExternalProcessing) => {
    const suffix = `cloud-consent-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const character = await prisma.character.create({ data: { name: `${suffix} character` } })
    const session = await prisma.session.create({
      data: { title: `${suffix} session`, mode: 'CHARACTER_FIRST' },
    })
    const provider = await prisma.providerConfig.create({
      data: {
        name: `${suffix} provider`,
        adapter: 'REMOTE_TEST',
        model: 'test-model',
        isEnabled: true,
        isDefault: false,
      },
    })

    try {
      await prisma.sessionParticipant.create({
        data: {
          sessionId: session.id,
          characterId: character.id,
          displayName: character.name,
        },
      })

      const response = await request(app)
        .post(`/api/sessions/${session.id}/messages`)
        .send({
          content: 'Do not send this without permission.',
          providerId: provider.id,
          ...(allowExternalProcessing === undefined ? {} : { allowExternalProcessing }),
        })

      expect(response.status).toBe(428)
      expect(response.body.error).toBe('EXTERNAL_PROCESSING_CONFIRMATION_REQUIRED')
      expect(await prisma.message.count({ where: { sessionId: session.id } })).toBe(0)
    } finally {
      await prisma.message.deleteMany({ where: { sessionId: session.id } })
      await prisma.sessionParticipant.deleteMany({ where: { sessionId: session.id } })
      await prisma.session.delete({ where: { id: session.id } })
      await prisma.character.delete({ where: { id: character.id } })
      await prisma.providerConfig.delete({ where: { id: provider.id } })
    }
  })

  it('proceeds past the consent gate only after explicit cloud approval', async () => {
    const suffix = `cloud-approved-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const character = await prisma.character.create({ data: { name: `${suffix} character` } })
    const session = await prisma.session.create({
      data: { title: `${suffix} session`, mode: 'CHARACTER_FIRST' },
    })
    const provider = await prisma.providerConfig.create({
      data: {
        name: `${suffix} provider`,
        adapter: 'REMOTE_TEST',
        model: 'test-model',
        isEnabled: true,
        isDefault: false,
      },
    })

    try {
      await prisma.sessionParticipant.create({
        data: {
          sessionId: session.id,
          characterId: character.id,
          displayName: character.name,
        },
      })

      const response = await request(app)
        .post(`/api/sessions/${session.id}/messages`)
        .send({
          content: 'This message is explicitly approved for cloud processing.',
          providerId: provider.id,
          allowExternalProcessing: true,
        })

      // REMOTE_TEST is intentionally unsupported by the runtime, so generation
      // fails after authorization. A 503 proves the request passed the 428 gate.
      expect(response.status).toBe(503)
      expect(response.body.error).toBe('INTERNAL')
      expect(await prisma.message.count({ where: { sessionId: session.id } })).toBe(1)
    } finally {
      await prisma.message.deleteMany({ where: { sessionId: session.id } })
      await prisma.sessionParticipant.deleteMany({ where: { sessionId: session.id } })
      await prisma.session.delete({ where: { id: session.id } })
      await prisma.character.delete({ where: { id: character.id } })
      await prisma.providerConfig.delete({ where: { id: provider.id } })
    }
  })

  it('keeps chat usable with a loopback local provider and no cloud consent', async () => {
    const suffix = `local-consent-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const character = await prisma.character.create({ data: { name: `${suffix} character` } })
    const session = await prisma.session.create({
      data: { title: `${suffix} session`, mode: 'CHARACTER_FIRST' },
    })
    const provider = await prisma.providerConfig.create({
      data: {
        name: `${suffix} provider`,
        adapter: 'GGUF',
        endpoint: 'http://127.0.0.1:11434',
        model: 'local-test-model',
        isEnabled: true,
        isDefault: false,
      },
    })

    try {
      await prisma.sessionParticipant.create({
        data: {
          sessionId: session.id,
          characterId: character.id,
          displayName: character.name,
        },
      })

      const response = await request(app)
        .post(`/api/sessions/${session.id}/messages`)
        .send({
          content: 'This stays on the configured local runtime.',
          providerId: provider.id,
          allowExternalProcessing: false,
        })

      expect(response.status).toBe(503)
      expect(response.body.error).toBe('INTERNAL')
      expect(response.body.message).toContain('provider is unavailable')
      expect(await prisma.message.count({ where: { sessionId: session.id } })).toBe(1)
    } finally {
      await prisma.message.deleteMany({ where: { sessionId: session.id } })
      await prisma.sessionParticipant.deleteMany({ where: { sessionId: session.id } })
      await prisma.session.delete({ where: { id: session.id } })
      await prisma.character.delete({ where: { id: character.id } })
      await prisma.providerConfig.delete({ where: { id: provider.id } })
    }
  })
})
