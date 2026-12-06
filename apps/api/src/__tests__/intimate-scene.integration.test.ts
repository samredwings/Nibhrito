import { afterAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'

const app = createApp()
const suffix = `f11-${Date.now()}`
const sessionIds: string[] = []
const characterIds: string[] = []

async function createSession(age: number | null) {
  const character = await request(app)
    .post('/api/characters')
    .send({ name: `F11 ${suffix} ${characterIds.length}`, ...(age === null ? {} : { age }) })
    .expect(201)
  characterIds.push(character.body.data.id)
  const session = await request(app)
    .post('/api/sessions')
    .send({ title: `F11 ${suffix}`, mode: 'CHARACTER_FIRST', characterIds: [character.body.data.id] })
    .expect(201)
  sessionIds.push(session.body.data.id)
  return session.body.data.id as string
}

afterAll(async () => {
  await prisma.session.deleteMany({ where: { id: { in: sessionIds } } })
  await prisma.character.deleteMany({ where: { id: { in: characterIds } } })
  await prisma.$disconnect()
})

describe.skipIf(!process.env.DATABASE_URL)('F-11 intimate scene API', () => {
  it('rejects a scene when a fictional character has no verified adult age', async () => {
    const sessionId = await createSession(null)
    const response = await request(app)
      .post(`/api/sessions/${sessionId}/intimate-scene/start`)
      .send({ intensity: 8, consentConfirmed: true, situation: 'Two fictional adults reunite after a journey.' })
      .expect(403)
    expect(response.body.error).toBe('ADULT_CAST_REQUIRED')
  })

  it('requires explicit user consent before starting', async () => {
    const sessionId = await createSession(26)
    const response = await request(app)
      .post(`/api/sessions/${sessionId}/intimate-scene/start`)
      .send({ intensity: 5, consentConfirmed: false, situation: 'A user-written scene premise.' })
      .expect(400)
    expect(response.body.error).toBe('CONSENT_REQUIRED')
  })

  it('persists the intensity ladder, every transition and aftercare completion', async () => {
    const sessionId = await createSession(29)
    const started = await request(app)
      .post(`/api/sessions/${sessionId}/intimate-scene/start`)
      .send({ intensity: 8, consentConfirmed: true, situation: 'Two fictional adults reunite after a journey.' })
      .expect(201)
    expect(started.body.data.adultCastEligible).toBe(true)
    expect(started.body.data.sceneState.phase).toBe('INTRO')
    expect(started.body.data.sceneState.intimateModeEnabled).toBe(true)
    expect(started.body.data.sceneState.situation).toBe('Two fictional adults reunite after a journey.')

    const phases = ['BUILD', 'INTIMATE', 'CLIMAX', 'AFTERCARE']
    for (const phase of phases) {
      const advanced = await request(app)
        .post(`/api/sessions/${sessionId}/intimate-scene/advance`)
        .send({})
        .expect(200)
      expect(advanced.body.data.sceneState.phase).toBe(phase)
    }

    const completed = await request(app)
      .post(`/api/sessions/${sessionId}/intimate-scene/complete`)
      .send({})
      .expect(200)
    expect(completed.body.data.sceneState.intimateModeEnabled).toBe(false)
    expect(completed.body.data.sceneState.completedAt).toBeTruthy()
    expect(completed.body.data.transitions).toHaveLength(6)

    const reloaded = await request(app).get(`/api/sessions/${sessionId}/intimate-scene`).expect(200)
    expect(reloaded.body.data.sceneState.phase).toBe('AFTERCARE')
    expect(reloaded.body.data.transitions.map((entry: { toPhase: string }) => entry.toPhase)).toEqual([
      'INTRO', 'BUILD', 'INTIMATE', 'CLIMAX', 'AFTERCARE', 'AFTERCARE',
    ])
  })

  it('allows intensity changes only when the current phase remains on the new ladder', async () => {
    const sessionId = await createSession(32)
    await request(app)
      .post(`/api/sessions/${sessionId}/intimate-scene/start`)
      .send({ intensity: 2, consentConfirmed: true, situation: 'A fictional adult couple reconnects.' })
      .expect(201)
    await request(app).patch(`/api/sessions/${sessionId}/intimate-scene/intensity`).send({ intensity: 8 }).expect(200)
    const advanced = await request(app).post(`/api/sessions/${sessionId}/intimate-scene/advance`).send({}).expect(200)
    expect(advanced.body.data.sceneState.phase).toBe('BUILD')
    await request(app).post(`/api/sessions/${sessionId}/intimate-scene/advance`).send({}).expect(200)
    const conflict = await request(app).patch(`/api/sessions/${sessionId}/intimate-scene/intensity`).send({ intensity: 2 }).expect(422)
    expect(conflict.body.error).toBe('INTENSITY_CONFLICT')
  })

  it('allows an immediate move to aftercare from any active phase', async () => {
    const sessionId = await createSession(35)
    await request(app)
      .post(`/api/sessions/${sessionId}/intimate-scene/start`)
      .send({ intensity: 8, consentConfirmed: true, situation: 'A fictional adult couple shares a quiet reunion.' })
      .expect(201)
    const aftercare = await request(app).post(`/api/sessions/${sessionId}/intimate-scene/aftercare`).send({}).expect(200)
    expect(aftercare.body.data.sceneState.phase).toBe('AFTERCARE')
    expect(aftercare.body.data.transitions.at(-1).action).toBe('AFTERCARE')
  })

  it('uses a shorter ladder for low intensity and cannot skip phases', async () => {
    const sessionId = await createSession(23)
    await request(app)
      .post(`/api/sessions/${sessionId}/intimate-scene/start`)
      .send({ intensity: 2, consentConfirmed: true, situation: 'A gentle reunion between fictional adults.' })
      .expect(201)

    const build = await request(app).post(`/api/sessions/${sessionId}/intimate-scene/advance`).send({}).expect(200)
    expect(build.body.data.sceneState.phase).toBe('BUILD')
    const aftercare = await request(app).post(`/api/sessions/${sessionId}/intimate-scene/advance`).send({}).expect(200)
    expect(aftercare.body.data.sceneState.phase).toBe('AFTERCARE')
    await request(app).post(`/api/sessions/${sessionId}/intimate-scene/advance`).send({}).expect(409)
  })
})
