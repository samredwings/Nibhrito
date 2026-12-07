import { describe, expect, it } from 'vitest'
import { buildStoryCastExtractionInput, parseStoryCastResponse, type StoryCastSource } from './story-cast'

const imported: StoryCastSource = {
  mode: 'IMPORT',
  title: 'The Far Bank',
  storyText: 'Mira kept the brass key hidden. Rafi waited at the ferry landing.',
}

describe('story character extraction', () => {
  it('asks the model to extract distinct character profiles from an imported story', () => {
    const input = buildStoryCastExtractionInput(imported)

    expect(input.systemPrompt).toContain('JSON')
    expect(input.systemPrompt).toContain('Do not invent facts')
    expect(input.messages[0].content).toContain(imported.storyText)
    expect(input.messages[0].content).toContain('The Far Bank')
  })

  it('asks the model to propose a story cast from an AI generation brief', () => {
    const input = buildStoryCastExtractionInput({
      mode: 'GENERATE',
      title: 'The Lantern Archive',
      genre: 'Mystery',
      setting: 'A rain-soaked archive in old Dhaka',
      tone: 'Atmospheric and hopeful',
      premise: 'Mira and Rafi discover a missing ledger.',
      narration: 'Third person',
      language: 'en',
    })

    expect(input.messages[0].content).toContain('Mira and Rafi')
    expect(input.messages[0].content).toContain('A rain-soaked archive in old Dhaka')
    expect(input.systemPrompt).toContain('story characters')
  })

  it('parses and normalizes story characters returned as JSON', () => {
    const characters = parseStoryCastResponse(JSON.stringify({ characters: [
      { name: ' Mira ', age: 28, gender: 'woman', personality: 'Observant', backstory: 'A dock archivist', voiceStyle: 'Quiet and precise' },
      { name: 'Rafi', age: 31, personality: 'Loyal', backstory: 'A local cartographer' },
      { name: 'MIRA', personality: 'Duplicate should be ignored' },
    ] }))

    expect(characters).toHaveLength(2)
    expect(characters[0]).toMatchObject({ name: 'Mira', age: 28, gender: 'woman', personality: 'Observant' })
    expect(characters[0]).not.toHaveProperty('roleplayInstructions')
    expect(characters[1]).toMatchObject({ name: 'Rafi', personality: 'Loyal' })
  })

  it('supports fenced JSON and omits ages that are outside the adult character schema', () => {
    const characters = parseStoryCastResponse('```json\n[{"name":"Tariq","age":17,"backstory":"Lives near the river."}]\n```')

    expect(characters).toEqual([{ name: 'Tariq', backstory: 'Lives near the river.' }])
  })

  it('rejects malformed model output and an empty character list', () => {
    expect(() => parseStoryCastResponse('not json')).toThrow(/valid character list/i)
    expect(() => parseStoryCastResponse('{"characters":[]}')).toThrow(/at least one character/i)
  })
})
