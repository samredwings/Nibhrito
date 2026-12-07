import { describe, expect, it } from 'vitest'
import type { SendMessagePayload as MessagePayload } from '../schemas/message'
import type { SendMessagePayload as ChatPayload } from '../schemas/chat'
import { SendMessageSchema } from '../schemas/message'
import { SendMessageInputSchema } from '../schemas'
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

  it('rejects a character age below the adult minimum', () => {
    expect(() => CharacterCreateSchema.parse({ name: 'Mira', age: 17 })).toThrow()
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
