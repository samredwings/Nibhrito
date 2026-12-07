import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'

const app = createApp()
const TEST_PIN = '482951'
const PIN_HEADER = 'x-local-pin'
const previousAuthMode = process.env.NIBHRITO_AUTH

beforeAll(async () => {
  process.env.NIBHRITO_AUTH = 'on'
  await prisma.localProfile.deleteMany()
  await request(app)
    .post('/api/profile/setup')
    .send({ pin: TEST_PIN, name: 'Integration Test' })
    .expect(201)
})

beforeEach(async () => {
  await prisma.message.deleteMany()
  await prisma.sceneState.deleteMany()
  await prisma.sessionParticipant.deleteMany()
  await prisma.session.deleteMany()
  await prisma.memory.deleteMany()
  await prisma.lorebookEntry.deleteMany()
  await prisma.providerConfig.deleteMany()
  await prisma.character.deleteMany()
})

afterAll(async () => {
  await prisma.localProfile.deleteMany()
  if (previousAuthMode === undefined) delete process.env.NIBHRITO_AUTH
  else process.env.NIBHRITO_AUTH = previousAuthMode
  await prisma.$disconnect()
})

async function createCharacter(name = 'Mira'): Promise<{ id: string; name: string }> {
  const response = await request(app)
    .post('/api/characters')
    .set(PIN_HEADER, TEST_PIN)
    .send({
      name,
      language: 'bn',
      personality: 'Guarded, warm underneath.',
      backstory: 'Grew up beside the river.',
    })
    .expect(201)
  return response.body.data as { id: string; name: string }
}

async function createSession(characterId: string): Promise<{
  id: string
  participants: Array<{ characterId: string }>
  sceneState: { presentIds: string[] }
}> {
  const response = await request(app)
    .post('/api/sessions')
    .set(PIN_HEADER, TEST_PIN)
    .send({
      title: 'Rain on the ghat',
      mode: 'CHARACTER_FIRST',
      language: 'bn',
      characterIds: [characterId],
    })
    .expect(201)
  return response.body.data
}

describe('the database-backed chat loop', () => {
  it('creates a character and a session with its cast attached', async () => {
    const character = await createCharacter()
    const session = await createSession(character.id)
    expect(session.participants).toHaveLength(1)
    expect(session.participants[0].characterId).toBe(character.id)
    expect(session.sceneState.presentIds).toContain(character.id)
  })

  it('preserves the selected order when attaching an ensemble story cast', async () => {
    const first = await createCharacter('First selection')
    const second = await createCharacter('Second selection')
    const response = await request(app)
      .post('/api/sessions')
      .set(PIN_HEADER, TEST_PIN)
      .send({
        title: 'An ensemble story',
        mode: 'ENSEMBLE_FIRST',
        language: 'en',
        characterIds: [second.id, first.id],
      })
      .expect(201)

    expect(response.body.data.participants.map((participant: { characterId: string }) => participant.characterId))
      .toEqual([second.id, first.id])

    const reloaded = await request(app)
      .get(`/api/sessions/${response.body.data.id}`)
      .set(PIN_HEADER, TEST_PIN)
      .expect(200)

    expect(reloaded.body.data.participants.map((participant: { characterId: string }) => participant.characterId))
      .toEqual([second.id, first.id])

    const third = await createCharacter('Added later')
    await request(app)
      .post(`/api/sessions/${response.body.data.id}/participants`)
      .set(PIN_HEADER, TEST_PIN)
      .send({ characterId: third.id })
      .expect(201)

    const afterAppend = await request(app)
      .get(`/api/sessions/${response.body.data.id}`)
      .set(PIN_HEADER, TEST_PIN)
      .expect(200)

    expect(afterAppend.body.data.participants.map((participant: { characterId: string }) => participant.characterId))
      .toEqual([second.id, first.id, third.id])
  })

  it('keeps scene presence unique when a participant is removed and re-added', async () => {
    const host = await createCharacter('Host')
    const guest = await createCharacter('Guest')
    const session = await createSession(host.id)

    const added = await request(app)
      .post(`/api/sessions/${session.id}/participants`)
      .set(PIN_HEADER, TEST_PIN)
      .send({ characterId: guest.id })
      .expect(201)

    await request(app)
      .delete(`/api/sessions/${session.id}/participants/${added.body.data.id}`)
      .set(PIN_HEADER, TEST_PIN)
      .expect(204)

    // A stale scene-presence entry can survive from an earlier version of
    // the participant flow. Re-adding must normalize it instead of pushing
    // another copy into the scalar list.
    await prisma.sceneState.update({
      where: { sessionId: session.id },
      data: { presentIds: { push: guest.id } },
    })

    await request(app)
      .post(`/api/sessions/${session.id}/participants`)
      .set(PIN_HEADER, TEST_PIN)
      .send({ characterId: guest.id })
      .expect(201)

    const reloaded = await request(app)
      .get(`/api/sessions/${session.id}`)
      .set(PIN_HEADER, TEST_PIN)
      .expect(200)

    expect(reloaded.body.data.sceneState.presentIds.filter((id: string) => id === guest.id)).toHaveLength(1)
  })

  it('rejects a session whose character does not exist', async () => {
    await request(app)
      .post('/api/sessions')
      .set(PIN_HEADER, TEST_PIN)
      .send({
        title: 'Ghost',
        mode: 'CHARACTER_FIRST',
        language: 'en',
        characterIds: ['11111111-1111-4111-8111-111111111111'],
      })
      .expect(400)
  })

  it('stores a user and assistant turn and reads them back in order', async () => {
    const character = await createCharacter()
    const session = await createSession(character.id)
    const sent = await request(app)
      .post(`/api/sessions/${session.id}/messages`)
      .set(PIN_HEADER, TEST_PIN)
      .set('accept', 'application/json')
      .send({ content: 'The rain is starting again.' })
      .expect(201)
    expect(sent.body.data.userMessage.role).toBe('USER')
    expect(sent.body.data.assistantMessage.role).toBe('ASSISTANT')
    expect(sent.body.data.assistantMessage.content.length).toBeGreaterThan(0)
    const read = await request(app)
      .get(`/api/sessions/${session.id}/messages`)
      .set(PIN_HEADER, TEST_PIN)
      .expect(200)
    expect(read.body.data.map((message: { role: string }) => message.role)).toEqual(['USER', 'ASSISTANT'])
    expect(read.body.data[0].content).toBe('The rain is starting again.')
  })

  it('streams token and done events through the session-scoped messages route', async () => {
    const character = await createCharacter()
    const session = await createSession(character.id)

    const streamed = await request(app)
      .post(`/api/sessions/${session.id}/messages`)
      .set(PIN_HEADER, TEST_PIN)
      .set('accept', 'text/event-stream')
      .send({ content: 'The river is rising.' })
      .expect(200)
      .expect('content-type', /text\/event-stream/)

    expect(streamed.text).toContain('event: token')
    expect(streamed.text).toContain('event: done')
    expect(streamed.text).toContain('"assistantMessage"')
    expect(streamed.text).toContain('"The river is rising."')
  })

  it('refuses to answer in a session with no participants', async () => {
    const orphan = await prisma.session.create({
      data: { title: 'Orphan', mode: 'CHARACTER_FIRST', language: 'en' },
    })
    await request(app)
      .post(`/api/sessions/${orphan.id}/messages`)
      .set(PIN_HEADER, TEST_PIN)
      .send({ content: 'Anyone there?' })
      .expect(400)
  })

  it('rejects a wrong PIN and accepts the configured PIN', async () => {
    await request(app).get('/api/sessions').set(PIN_HEADER, '0000').expect(401)
    await request(app).get('/api/sessions').set(PIN_HEADER, TEST_PIN).expect(200)
  })
})
