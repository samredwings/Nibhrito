import { afterAll, beforeEach, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'

const app = createApp()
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
  await prisma.$disconnect()
})

async function createCharacter(name = 'Mira'): Promise<{ id: string; name: string }> {
  const response = await request(app)
    .post('/api/characters')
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
      .expect(200)

    expect(reloaded.body.data.participants.map((participant: { characterId: string }) => participant.characterId))
      .toEqual([second.id, first.id])

    const third = await createCharacter('Added later')
    await request(app)
      .post(`/api/sessions/${response.body.data.id}/participants`)
      .send({ characterId: third.id })
      .expect(201)

    const afterAppend = await request(app)
      .get(`/api/sessions/${response.body.data.id}`)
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
      .send({ characterId: guest.id })
      .expect(201)

    await request(app)
      .delete(`/api/sessions/${session.id}/participants/${added.body.data.id}`)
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
      .send({ characterId: guest.id })
      .expect(201)

    const reloaded = await request(app)
      .get(`/api/sessions/${session.id}`)
      .expect(200)

    expect(reloaded.body.data.sceneState.presentIds.filter((id: string) => id === guest.id)).toHaveLength(1)
  })

  it('rejects a session whose character does not exist', async () => {
    await request(app)
      .post('/api/sessions')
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
      .set('accept', 'application/json')
      .send({ content: 'The rain is starting again.' })
      .expect(201)
    expect(sent.body.data.userMessage.role).toBe('USER')
    expect(sent.body.data.assistantMessage.role).toBe('ASSISTANT')
    expect(sent.body.data.assistantMessage.content.length).toBeGreaterThan(0)
    const read = await request(app)
      .get(`/api/sessions/${session.id}/messages`)
      .expect(200)
    expect(read.body.data.map((message: { role: string }) => message.role)).toEqual(['USER', 'ASSISTANT'])
    expect(read.body.data[0].content).toBe('The rain is starting again.')
  })

  it('streams token and done events through the session-scoped messages route', async () => {
    const character = await createCharacter()
    const session = await createSession(character.id)

    const streamed = await request(app)
      .post(`/api/sessions/${session.id}/messages`)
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
      .send({ content: 'Anyone there?' })
      .expect(400)
  })

})
