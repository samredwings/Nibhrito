import { describe, expect, it } from 'vitest'
import type { SendMessageInput } from '../types/message'
import type { SendMessagePayload as MessagePayload } from '../schemas/message'
import type { SendMessagePayload as ChatPayload } from '../schemas/chat'
import { SendMessageSchema } from '../schemas/message'
import { SendMessageInputSchema } from '../schemas'
import { STORY_SOURCE_CHARACTER_LIMIT, StoryCastPreviewSchema } from '../schemas/story'
import {
  CharacterCreateSchema,
  ParticipantCreateSchema,
  SessionCreateSchema,
} from '../schemas'

const characterId = '00000000-0000-4000-8000-000000000001'

describe('contract schemas', () => {
  it('exports distinct message payload types alongside their Zod schemas', () => {
    const message: MessagePayload = { sessionId: characterId, content: 'Hello', intensity: 5 }
    const chat: ChatPayload = { sessionId: characterId, content: 'Hello', intensity: 5 }
    expect(SendMessageSchema.parse(message)).toMatchObject({ content: 'Hello' })
    expect(SendMessageInputSchema.parse(chat)).toMatchObject({ content: 'Hello' })
  })

  it('keeps the client chat contract aligned with provider and consent fields accepted by the API', () => {
    const parsed = SendMessageInputSchema.parse({
      sessionId: characterId,
      content: 'Continue the scene.',
      providerId: characterId,
      allowExternalProcessing: false,
    })

    expect(parsed).toMatchObject({
      providerId: characterId,
      allowExternalProcessing: false,
      intensity: 5,
    })
  })

  it('exposes provider, consent and corpus fields on the typed message input', () => {
    const message: SendMessageInput = {
      sessionId: characterId,
      content: 'Continue the scene.',
      providerId: characterId,
      allowExternalProcessing: false,
      corpusChunks: [{ id: 'local-term', content: 'বৃষ্টি: rain' }],
    }

    expect(message.allowExternalProcessing).toBe(false)
    expect(message.corpusChunks?.[0].id).toBe('local-term')
  })

  it('enforces the shared imported-story character limit at the API boundary', () => {
    const storyText = 'x'.repeat(STORY_SOURCE_CHARACTER_LIMIT)
    const parsed = StoryCastPreviewSchema.parse({
      mode: 'IMPORT',
      title: 'The Far Bank',
      storyText,
    })
    expect(parsed.mode).toBe('IMPORT')
    if (parsed.mode !== 'IMPORT') throw new Error('Expected an imported-story payload.')
    expect(parsed.storyText).toHaveLength(8_000)
    expect(parsed.allowExternalProcessing).toBe(false)
    expect(() => StoryCastPreviewSchema.parse({
      mode: 'IMPORT',
      title: 'Too long',
      storyText: storyText + 'x',
    })).toThrow()
  })

  it('caps client-supplied corpus context', () => {
    const chunks = [{ id: 'corpus-1', content: 'x'.repeat(500) }]
    expect(SendMessageSchema.parse({ sessionId: characterId, content: 'Hello', corpusChunks: chunks }).corpusChunks).toHaveLength(1)
    expect(() => SendMessageSchema.parse({
      sessionId: characterId,
      content: 'Hello',
      corpusChunks: Array.from({ length: 5 }, (_, index) => ({ id: `corpus-${index}`, content: 'x'.repeat(500) })),
    })).toThrow('Corpus context exceeds 2400 characters.')
  })

  it('accepts character ages below eighteen as profile data', () => {
    expect(CharacterCreateSchema.parse({ name: 'Mira', age: 17 })).toMatchObject({ name: 'Mira', age: 17 })
  })

  it('accepts a complete character card with reusable creative and roleplay fields', () => {
    const profile = CharacterCreateSchema.parse({
      name: 'Mira', title: 'The quiet archivist', description: 'An observant keeper of forgotten stories.',
      age: 28, gender: 'woman', pronouns: 'she/her', species: 'Human', occupation: 'Archivist',
      appearance: 'Dark curls, amber eyes, charcoal coat.', personality: 'Witty, guarded, thoughtful.',
      backstory: 'Raised near the old city library.', scenario: 'A storm has closed the archive for the night.',
      greeting: 'Mira looks up from the desk. “You came back.”',
      exampleDialogue: '{{char}}: “I notice more than I say.”',
      keyMemories: 'She keeps the first letter she ever received.',
      tags: ['slow-burn', 'mystery', 'fantasy'], voiceStyle: 'Measured, warm, dry humour.',
      roleplayInstructions: 'Never narrate the user’s decisions.',
      portraitUrl: 'https://images.example.test/mira.png', language: 'en',
    })

    expect(profile).toMatchObject({
      name: 'Mira', title: 'The quiet archivist', pronouns: 'she/her', species: 'Human',
      occupation: 'Archivist', tags: ['slow-burn', 'mystery', 'fantasy'],
      scenario: 'A storm has closed the archive for the night.',
      portraitUrl: 'https://images.example.test/mira.png',
    })
  })

  it('limits character-card tags to twelve concise labels and validates portrait URLs', () => {
    expect(() => CharacterCreateSchema.parse({ name: 'Mira', tags: Array.from({ length: 13 }, (_, i) => `tag-${i}`) })).toThrow()
    expect(() => CharacterCreateSchema.parse({ name: 'Mira', portraitUrl: 'not-a-url' })).toThrow()
    expect(() => CharacterCreateSchema.parse({ name: 'Mira', portraitUrl: 'data:image/svg+xml;base64,PHN2Zz4=' })).toThrow()
    expect(CharacterCreateSchema.parse({ name: 'Mira', portraitUrl: 'data:image/webp;base64,aGVsbG8=' }).portraitUrl).toBe('data:image/webp;base64,aGVsbG8=')
    expect(() => CharacterCreateSchema.parse({ name: 'Mira', appearance: 'x'.repeat(4001) })).toThrow()
  })

  it('accepts a supported character-first session', () => {
    expect(SessionCreateSchema.parse({
      title: 'A story',
      mode: 'CHARACTER_FIRST',
      characterIds: [characterId],
    })).toMatchObject({
      title: 'A story', mode: 'CHARACTER_FIRST', language: 'en',
      characterIds: [characterId],
    })
  })

  it('rejects duplicate character ids in a session cast', () => {
    expect(() => SessionCreateSchema.parse({
      title: 'A story',
      mode: 'CHARACTER_FIRST',
      characterIds: [characterId, characterId],
    })).toThrow()
  })

  it('trims participant display names and rejects whitespace-only names', () => {
    expect(ParticipantCreateSchema.parse({
      characterId,
      displayName: '  Mira  ',
    }).displayName).toBe('Mira')

    expect(() => ParticipantCreateSchema.parse({
      characterId,
      displayName: '   ',
    })).toThrow()
  })
})

describe('story user-character session mapping', () => {
  it('allows a separate default user character and story-specific display name', () => {
    const parsed = SessionCreateSchema.parse({
      title: 'The Far Bank',
      mode: 'ENSEMBLE_FIRST',
      language: 'en',
      characterIds: [characterId],
      userCharacterId: '00000000-0000-4000-8000-000000000002',
      userCharacterName: 'Mira',
      characterDisplayNames: ['Rafi'],
    })

    expect(parsed.userCharacterId).toBe('00000000-0000-4000-8000-000000000002')
    expect(parsed.userCharacterName).toBe('Mira')
    expect(parsed.characterDisplayNames).toEqual(['Rafi'])
  })
})
