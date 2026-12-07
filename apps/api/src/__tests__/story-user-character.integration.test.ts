import { afterAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'

const app = createApp()
const suffix = `story-${Date.now()}`

afterAll(async () => {
  await prisma.$disconnect()
})

describe('story role assignments', () => {
  it('creates one stable default user profile and keeps it separate from AI participants', async () => {
    const library = await request(app).get('/api/characters').expect(200)
    const userCharacter = library.body.data.find((character: { isDefaultUser: boolean }) => character.isDefaultUser)
    expect(userCharacter).toMatchObject({ isDefaultUser: true })

    const repeatedLibrary = await request(app).get('/api/characters').expect(200)
    expect(repeatedLibrary.body.data.filter((character: { isDefaultUser: boolean }) => character.isDefaultUser)).toHaveLength(1)

    const saved = await request(app).post('/api/characters').send({
      name: `Rafi ${suffix}`,
      age: 28,
      personality: 'A loyal cartographer',
      backstory: 'Knows the river district.',
    }).expect(201)
    const session = await request(app).post('/api/sessions').send({
      title: `The Far Bank ${suffix}`,
      mode: 'ENSEMBLE_FIRST',
      language: 'en',
      characterIds: [saved.body.data.id],
      characterDisplayNames: ['Rafi'],
      userCharacterId: userCharacter.id,
      userCharacterName: 'Mira',
    }).expect(201)

    expect(session.body.data.userCharacterId).toBe(userCharacter.id)
    expect(session.body.data.userCharacterName).toBe('Mira')
    expect(session.body.data.userCharacter.id).toBe(userCharacter.id)
    expect(session.body.data.participants.map((participant: { displayName: string }) => participant.displayName)).toEqual(['Rafi'])
  })

  it('identifies characters from imported and AI-generated story briefs', async () => {
    const imported = await request(app).post('/api/stories/cast').send({
      mode: 'IMPORT',
      title: `The Far Bank ${suffix}`,
      storyText: 'Mira kept the brass key hidden. Rafi waited beside the ferry.',
    }).expect(200)
    expect(imported.body.data.characters.map((character: { name: string }) => character.name)).toEqual(['Mira', 'Rafi'])

    const generated = await request(app).post('/api/stories/cast').send({
      mode: 'GENERATE',
      title: `The Lantern Archive ${suffix}`,
      genre: 'Mystery',
      premise: 'Mira and Rafi discover a missing ledger.',
      language: 'en',
    }).expect(200)
    expect(generated.body.data.characters.map((character: { name: string }) => character.name)).toEqual(['Mira', 'Rafi'])
  })
})
