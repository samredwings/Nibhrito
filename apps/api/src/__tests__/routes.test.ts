import { afterAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'

const app = createApp()

afterAll(async () => {
  await prisma.$disconnect()
})

describe('API routes', () => {
  it('reports whether local PIN authentication is enabled for this deployment', async () => {
    const oldNodeEnv = process.env.NODE_ENV
    const oldPinRequirement = process.env.NIBHRITO_REQUIRE_LOCAL_PIN
    process.env.NODE_ENV = 'production'
    try {
      delete process.env.NIBHRITO_REQUIRE_LOCAL_PIN
      const parked = await request(app).get('/api/auth/status')
      expect(parked.status).toBe(200)
      expect(parked.body.data.required).toBe(false)

      process.env.NIBHRITO_REQUIRE_LOCAL_PIN = 'true'
      const protectedDeployment = await request(app).get('/api/auth/status')
      expect(protectedDeployment.status).toBe(200)
      expect(protectedDeployment.body.data.required).toBe(true)
    } finally {
      if (oldNodeEnv === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = oldNodeEnv
      if (oldPinRequirement === undefined) delete process.env.NIBHRITO_REQUIRE_LOCAL_PIN
      else process.env.NIBHRITO_REQUIRE_LOCAL_PIN = oldPinRequirement
    }
  })

  it('blocks untrusted browser origins before they can call first-run profile setup', async () => {
    const response = await request(app)
      .post('/api/profile/setup')
      .set('Origin', 'https://attacker.example')
      .send({ pin: '123456' })

    expect(response.status).toBe(403)
    expect(response.body.error).toBe('ORIGIN_FORBIDDEN')
    expect(response.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('allows the Capacitor WebView origin to complete a CORS preflight', async () => {
    const response = await request(app)
      .options('/api/profile/setup')
      .set('Origin', 'https://localhost')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type')

    expect(response.status).toBe(204)
    expect(response.headers['access-control-allow-origin']).toBe('https://localhost')
  })

  it('allows API routes without a PIN in production while local auth is parked', async () => {
    const old = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      const response = await request(app).post('/api/characters').send({ name: '' })
      expect(response.status).toBe(400)
      expect(response.body.error).toBe('VALIDATION_ERROR')
    } finally {
      if (old === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = old
    }
  })

  it('keeps message reads scoped to their owning session', async () => {
    const sessionIds: string[] = []
    try {
      const firstSession = await prisma.session.create({
        data: { title: 'Scoped messages A', mode: 'CHARACTER_FIRST' },
      })
      sessionIds.push(firstSession.id)
      const secondSession = await prisma.session.create({
        data: { title: 'Scoped messages B', mode: 'CHARACTER_FIRST' },
      })
      sessionIds.push(secondSession.id)

      await prisma.message.create({
        data: { sessionId: firstSession.id, role: 'USER', content: 'Only session A can see this.' },
      })
      await prisma.message.create({
        data: { sessionId: secondSession.id, role: 'USER', content: 'Only session B can see this.' },
      })

      const unscoped = await request(app).get('/api/messages')
      expect(unscoped.status).toBe(404)

      const scoped = await request(app).get(`/api/sessions/${firstSession.id}/messages`)
      expect(scoped.status).toBe(200)
      expect(scoped.body.data.map((message: { content: string }) => message.content))
        .toEqual(['Only session A can see this.'])
    } finally {
      await prisma.session.deleteMany({ where: { id: { in: sessionIds } } })
    }
  })

  it('returns health payload', async () => {
    const response = await request(app).get('/health')
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ status: 'ok' })
  })

  it('returns not found shape', async () => {
    const response = await request(app).get('/not-a-route')
    expect(response.status).toBe(404)
    expect(response.body).toEqual({ error: 'NOT_FOUND', message: 'Endpoint not found' })
  })

  it('validates character payload', async () => {
    const response = await request(app).post('/api/characters').send({ name: '' })
    expect(response.status).toBe(400)
    expect(response.body.error).toBe('VALIDATION_ERROR')
  })

  it('persists a complete character card and its portrait profile', async () => {
    const response = await request(app).post('/api/characters').send({
      name: 'Mira', title: 'The quiet archivist', description: 'An observant keeper of forgotten stories.',
      age: 28, gender: 'woman', pronouns: 'she/her', species: 'Human', occupation: 'Archivist',
      appearance: 'Dark curls, amber eyes, charcoal coat.', personality: 'Witty, guarded, thoughtful.',
      backstory: 'Raised near the old city library.', scenario: 'A storm closes the archive.',
      greeting: 'Mira looks up. “You came back.”', exampleDialogue: '{{char}}: “I notice more than I say.”',
      keyMemories: 'She keeps the first letter she ever received.', tags: ['slow-burn', 'mystery'],
      portraitUrl: 'https://images.example.test/mira.png', voiceStyle: 'Measured and warm.',
      roleplayInstructions: 'Never narrate the user’s decisions.', language: 'en',
    })

    expect(response.status).toBe(201)
    expect(response.body.data).toMatchObject({
      name: 'Mira', title: 'The quiet archivist', pronouns: 'she/her', species: 'Human',
      occupation: 'Archivist', scenario: 'A storm closes the archive.',
      tags: ['slow-burn', 'mystery'], visualProfile: { portraitUrl: 'https://images.example.test/mira.png' },
    })

    const uploadedPortrait = await request(app)
      .patch(`/api/characters/${response.body.data.id}`)
      .send({ portraitUrl: 'data:image/webp;base64,aGVsbG8=' })
    expect(uploadedPortrait.status).toBe(200)
    expect(uploadedPortrait.body.data.visualProfile.portraitUrl).toBe('data:image/webp;base64,aGVsbG8=')

    const persisted = await prisma.character.findUnique({
      where: { id: response.body.data.id }, include: { visualProfile: true },
    })
    expect(persisted).toMatchObject({
      appearance: 'Dark curls, amber eyes, charcoal coat.',
      greeting: 'Mira looks up. “You came back.”',
      exampleDialogue: '{{char}}: “I notice more than I say.”',
      keyMemories: 'She keeps the first letter she ever received.',
      visualProfile: { portraitUrl: 'data:image/webp;base64,aGVsbG8=' },
    })
    await prisma.character.delete({ where: { id: response.body.data.id } })
  })

  it('starts a roleplay with the saved character greeting and resolves character placeholders', async () => {
    const character = await prisma.character.create({
      data: {
        name: 'Mira', age: 28, greeting: '{{char}} looks up. “Hello, {{user}}.”',
      },
    })
    try {
      const created = await request(app).post('/api/sessions').send({
        title: 'A story with Mira', mode: 'CHARACTER_FIRST', characterIds: [character.id],
      })
      expect(created.status).toBe(201)
      expect(created.body.data.messages).toEqual([
        expect.objectContaining({ role: 'ASSISTANT', content: 'Mira looks up. “Hello, you.”' }),
      ])
      expect(created.body.data.messages[0].participantId).toBe(created.body.data.participants[0].id)
    } finally {
      if (character) await prisma.character.delete({ where: { id: character.id } }).catch(() => undefined)
    }
  })

  it('does not insert a character greeting before a generated or imported story prompt', async () => {
    const character = await prisma.character.create({
      data: { name: 'Mira', age: 28, greeting: '{{char}} says hello.' },
    })
    try {
      const created = await request(app).post('/api/sessions').send({
        title: 'A story with Mira', mode: 'STORY_FIRST', characterIds: [character.id],
      })
      expect(created.status).toBe(201)
      expect(created.body.data.messages).toEqual([])
    } finally {
      await prisma.character.delete({ where: { id: character.id } }).catch(() => undefined)
    }
  })

  it('returns 404 when patching a nonexistent session', async () => {
    const response = await request(app)
      .patch(`/api/sessions/${crypto.randomUUID()}`)
      .send({ title: 'Missing session' })
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('returns 404 when deleting a nonexistent session', async () => {
    const response = await request(app).delete(`/api/sessions/${crypto.randomUUID()}`)
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('returns 404 when patching a nonexistent character', async () => {
    const response = await request(app)
      .patch(`/api/characters/${crypto.randomUUID()}`)
      .send({ name: 'Missing character' })
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('returns 404 when deleting a nonexistent character', async () => {
    const response = await request(app).delete(`/api/characters/${crypto.randomUUID()}`)
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('validates memory payload', async () => {
    const response = await request(app).post('/api/memories').send({ content: '' })
    expect(response.status).toBe(400)
    expect(response.body.error).toBe('VALIDATION_ERROR')
  })

  it('exports, deletes, and restores a linked record from every backup collection', async () => {
    const suffix = `backup-roundtrip-${Date.now()}-${Math.random().toString(36).slice(2)}`
    const character = await prisma.character.create({ data: { name: `${suffix} character` } })
    const visualProfile = await prisma.visualProfile.create({
      data: { characterId: character.id, referenceUrl: 'local://backup-reference', portraitUrl: 'local://backup-portrait' },
    })
    const session = await prisma.session.create({
      data: { title: `${suffix} session`, mode: 'ROLEPLAY', userCharacterId: character.id },
    })
    const participant = await prisma.sessionParticipant.create({
      data: { sessionId: session.id, characterId: character.id, displayName: character.name },
    })
    const message = await prisma.message.create({
      data: { sessionId: session.id, participantId: participant.id, role: 'assistant', content: `${suffix} message` },
    })
    const memory = await prisma.memory.create({
      data: { characterId: character.id, sessionId: session.id, type: 'FACT', content: `${suffix} memory` },
    })
    const lorebook = await prisma.lorebookEntry.create({
      data: { keywords: suffix, content: `${suffix} lore entry` },
    })
    const sceneState = await prisma.sceneState.create({
      data: { sessionId: session.id, phase: 'BUILD', intensity: 6, situation: `${suffix} scene` },
    })
    const sceneTransition = await prisma.sceneTransition.create({
      data: { sceneStateId: sceneState.id, action: 'advance', fromPhase: 'INTRO', toPhase: 'BUILD', intensity: 6 },
    })
    const runtimeEvent = await prisma.sceneRuntimeEvent.create({
      data: { sceneStateId: sceneState.id, eventType: 'character-mood-change', data: { suffix, mood: 'focused' } },
    })
    const provider = await prisma.providerConfig.create({
      data: { name: suffix, adapter: 'ollama', endpoint: 'http://127.0.0.1:11434', model: 'test-model' },
    })
    const mediaAsset = await prisma.mediaAsset.create({
      data: { filename: `${suffix}.png`, mimeType: 'image/png', size: 12, url: 'local://backup-test' },
    })
    const generationJob = await prisma.generationJob.create({
      data: { type: 'image-generation', status: 'QUEUED' },
    })

    const exported = await request(app).get('/api/backup/export')
    expect(exported.status).toBe(200)
    expect(exported.headers['content-type']).toContain('application/json')
    expect(exported.body).toMatchObject({
      version: '3.0.0',
      data: {
        characters: expect.arrayContaining([expect.objectContaining({ id: character.id })]),
        visualProfiles: expect.arrayContaining([expect.objectContaining({ id: visualProfile.id })]),
        sessions: expect.arrayContaining([expect.objectContaining({ id: session.id })]),
        participants: expect.arrayContaining([expect.objectContaining({ id: participant.id })]),
        messages: expect.arrayContaining([expect.objectContaining({ id: message.id })]),
        memories: expect.arrayContaining([expect.objectContaining({ id: memory.id })]),
        lorebook: expect.arrayContaining([expect.objectContaining({ id: lorebook.id })]),
        sceneStates: expect.arrayContaining([expect.objectContaining({ id: sceneState.id })]),
        sceneTransitions: expect.arrayContaining([expect.objectContaining({ id: sceneTransition.id })]),
        sceneRuntimeEvents: expect.arrayContaining([expect.objectContaining({ id: runtimeEvent.id })]),
        providers: expect.arrayContaining([expect.objectContaining({ id: provider.id })]),
        mediaAssets: expect.arrayContaining([expect.objectContaining({ id: mediaAsset.id })]),
        generationJobs: expect.arrayContaining([expect.objectContaining({ id: generationJob.id })]),
      },
    })

    // Remove the fixture in dependency order to prove that import recreates it.
    await prisma.sceneRuntimeEvent.deleteMany({ where: { id: runtimeEvent.id } })
    await prisma.sceneTransition.deleteMany({ where: { id: sceneTransition.id } })
    await prisma.sceneState.deleteMany({ where: { id: sceneState.id } })
    await prisma.message.deleteMany({ where: { id: message.id } })
    await prisma.sessionParticipant.deleteMany({ where: { id: participant.id } })
    await prisma.memory.deleteMany({ where: { id: memory.id } })
    await prisma.session.deleteMany({ where: { id: session.id } })
    await prisma.visualProfile.deleteMany({ where: { id: visualProfile.id } })
    await prisma.lorebookEntry.deleteMany({ where: { id: lorebook.id } })
    await prisma.providerConfig.deleteMany({ where: { id: provider.id } })
    await prisma.mediaAsset.deleteMany({ where: { id: mediaAsset.id } })
    await prisma.generationJob.deleteMany({ where: { id: generationJob.id } })
    await prisma.character.deleteMany({ where: { id: character.id } })

    const restored = await request(app).post('/api/backup/import').send(exported.body)
    expect(restored.status).toBe(200)
    expect(restored.body.data).toMatchObject({ restored: true, version: '3.0.0' })

    const afterRestore = await request(app).get('/api/backup/export')
    expect(afterRestore.status).toBe(200)
    const restoredIds = [
      ['characters', character.id],
      ['visualProfiles', visualProfile.id],
      ['sessions', session.id],
      ['participants', participant.id],
      ['messages', message.id],
      ['memories', memory.id],
      ['lorebook', lorebook.id],
      ['sceneStates', sceneState.id],
      ['sceneTransitions', sceneTransition.id],
      ['sceneRuntimeEvents', runtimeEvent.id],
      ['providers', provider.id],
      ['mediaAssets', mediaAsset.id],
      ['generationJobs', generationJob.id],
    ] as const
    for (const [collection, id] of restoredIds) {
      expect(afterRestore.body.data[collection].some((row: { id: string }) => row.id === id)).toBe(true)
    }
  })

  it('validates lorebook payload', async () => {
    const response = await request(app).post('/api/lorebook').send({ keywords: '', content: '' })
    expect(response.status).toBe(400)
    expect(response.body.error).toBe('VALIDATION_ERROR')
  })
})
