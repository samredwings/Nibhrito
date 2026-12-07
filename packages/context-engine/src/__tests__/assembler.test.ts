import { describe, expect, it } from 'vitest'
import { assembleContext } from '../assembler'
import { buildBlocksWithBudget, estimateTokens } from '../budget'
import type { ContextSlot } from '../types'
import type { LorebookEntry } from '@nibhrito/contracts'

const baseInput = {
  character: { id: 'char-1', name: 'Mira', language: 'en' },
  session: { id: 'session-1', title: 'A new story', mode: 'CHARACTER_FIRST' },
  sceneState: null,
  participants: [],
  recentMessages: [{ role: 'USER', content: 'First turn' }],
  memories: [],
  loreEntries: [],
  corpusChunks: [],
  userMessage: 'Continue the story',
  intensity: 5,
}

describe('assembleContext', () => {
  it('keeps the canonical slot order and places the user message last', () => {
    const result = assembleContext({ ...baseInput, tokenBudget: 4000 })
    expect(result.blocks.map((block) => block.slot)).toEqual([
      'IDENTITY', 'RECENT_TURNS', 'USER_MESSAGE',
    ])
    expect(result.blocks.at(-1)?.slot).toBe('USER_MESSAGE')
  })

  it('injects adult character identity and roleplay performance rules into the identity block', () => {
    const result = assembleContext({
      ...baseInput,
      character: {
        ...baseInput.character,
        age: 28,
        gender: 'woman',
        roleplayInstructions: 'Role: Lead / initiator\\nConsent: ask before escalation\\nHard limits: none stated',
      },
      tokenBudget: 4000,
    })
    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')
    expect(identity?.text).toContain('Age: 28')
    expect(identity?.text).toContain('Gender: woman')
    expect(identity?.text).toContain('Roleplay direction:')
    expect(identity?.text).toContain('Consent: ask before escalation')
  })

  it('includes every selected saved character profile in ensemble story context', () => {
    const result = assembleContext({
      ...baseInput,
      character: { ...baseInput.character, personality: 'Careful and quietly strategic', backstory: 'Raised beside the river docks', voiceStyle: 'Measured and warm' },
      session: { ...baseInput.session, mode: 'ENSEMBLE_FIRST' },
      cast: [
        { id: 'char-1', name: 'Mira', displayName: 'Mira', age: 29, personality: 'Careful and quietly strategic', backstory: 'Raised beside the river docks', voiceStyle: 'Measured and warm', language: 'en' },
        { id: 'char-2', name: 'Rafi', displayName: 'Rafi', title: 'The streetwise guide', age: 31, gender: 'man', pronouns: 'he/him', species: 'Human', occupation: 'Guide', appearance: 'A weathered leather coat and a silver ring.', personality: 'Impulsive but loyal', backstory: 'Knows every alley in the old city', scenario: 'He knows a hidden route through the old city.', greeting: 'Rafi tips his hat.', exampleDialogue: '{{char}}: Keep up.', keyMemories: 'He owes Mira a favor.', tags: ['streetwise', 'loyal'], voiceStyle: 'Quick and dry', roleplayInstructions: 'Let Rafi take initiative while respecting the other characters.', language: 'en' },
      ],
      tokenBudget: 4000,
    })
    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')

    expect(identity?.text).toContain('Mira')
    expect(identity?.text).toContain('Careful and quietly strategic')
    expect(identity?.text).toContain('Raised beside the river docks')
    expect(identity?.text).toContain('Rafi')
    expect(identity?.text).toContain('Impulsive but loyal')
    expect(identity?.text).toContain('Knows every alley in the old city')
    expect(identity?.text).toContain('Gender: man')
    expect(identity?.text).toContain('Character title: The streetwise guide')
    expect(identity?.text).toContain('Pronouns: he/him')
    expect(identity?.text).toContain('Species: Human')
    expect(identity?.text).toContain('Appearance: A weathered leather coat and a silver ring.')
    expect(identity?.text).toContain('Character scenario: He knows a hidden route through the old city.')
    expect(identity?.text).toContain('Opening greeting reference: Rafi tips his hat.')
    expect(identity?.text).toContain('Example dialogue (style reference):\n{{char}}: Keep up.')
    expect(identity?.text).toContain('Character key memories: He owes Mira a favor.')
    expect(identity?.text).toContain('Character tags: streetwise, loyal')
    expect(identity?.text).toContain('Let Rafi take initiative')
    expect(identity?.text).toContain('ensemble-first')
  })

  it('keeps the selected default user character under user control in story context', () => {
    const result = assembleContext({
      ...baseInput,
      userCharacter: {
        id: 'default-user',
        name: 'Sam',
        displayName: 'Mira',
        personality: 'Curious and observant',
        backstory: 'A traveler who knows the old city',
        roleplayInstructions: 'The user decides Mira’s actions.',
      },
      tokenBudget: 4000,
    })
    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')

    expect(identity?.text).toContain('User-controlled story character: Mira')
    expect(identity?.text).toContain('Curious and observant')
    expect(identity?.text).toContain('The user decides Mira’s actions.')
    expect(identity?.text).toContain('Never write their dialogue, thoughts, feelings, decisions, consent, or actions')
  })

  it('injects the complete character card into the identity context', () => {
    const result = assembleContext({
      ...baseInput,
      character: {
        ...baseInput.character,
        title: 'The quiet archivist',
        description: 'An observant keeper of forgotten stories.',
        pronouns: 'she/her',
        species: 'Human',
        occupation: 'Archivist',
        appearance: 'Dark curls, amber eyes, charcoal coat.',
        scenario: 'A storm has closed the archive for the night.',
        greeting: 'Mira looks up from the desk. You came back.',
        exampleDialogue: '{{char}}: I notice more than I say.',
        keyMemories: 'She keeps the first letter she ever received.',
        tags: ['slow-burn', 'mystery', 'fantasy'],
      },
      tokenBudget: 4000,
    })
    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')
    expect(identity?.text).toContain('Character title: The quiet archivist')
    expect(identity?.text).toContain('Pronouns: she/her')
    expect(identity?.text).toContain('Species: Human')
    expect(identity?.text).toContain('Appearance: Dark curls, amber eyes, charcoal coat.')
    expect(identity?.text).toContain('Character scenario: A storm has closed the archive for the night.')
    expect(identity?.text).toContain('Opening greeting (voice and first-contact reference): Mira looks up from the desk. You came back.')
    expect(identity?.text).toContain('Example dialogue (style reference; do not speak for the user):\n{{char}}: I notice more than I say.')
    expect(identity?.text).toContain('Character key memories: She keeps the first letter she ever received.')
    expect(identity?.text).toContain('Character tags: slow-burn, mystery, fantasy')
  })

  it('keeps the current user turn out of recent history when it is also sent separately', () => {
    const result = assembleContext({
      ...baseInput,
      recentMessages: [
        { role: 'USER', content: 'Earlier turn' },
        { role: 'USER', content: 'Continue the story' },
      ],
      userMessage: 'Continue the story',
      tokenBudget: 4000,
    })
    const recent = result.blocks.find((block) => block.slot === 'RECENT_TURNS')
    const current = result.blocks.find((block) => block.slot === 'USER_MESSAGE')

    expect(recent?.text).toContain('Earlier turn')
    expect(recent?.text).not.toContain('Continue the story')
    expect(current?.text).toContain('User: Continue the story')
  })

  it('injects the confirmed intimate scene phase and intensity into the model context', () => {
    const result = assembleContext({
      ...baseInput,
      sceneState: {
        id: 'scene-1', sessionId: 'session-1', phase: 'INTIMATE', intensity: 8,
        presentIds: ['char-1'], intimateModeEnabled: true, consentConfirmed: true,
        situation: 'Two adult fictional characters reconnect after a long journey.',
      },
      tokenBudget: 4000,
    })
    const scene = result.blocks.find((block) => block.slot === 'SCENE_STATE')
    expect(scene?.text).toContain('Interactive scene engine: active')
    expect(scene?.text).toContain('Consent: explicitly confirmed')
    expect(scene?.text).toContain('Current phase: INTIMATE')
    expect(scene?.text).toContain('Intensity: 8/10')
    expect(scene?.text).toContain('User-written situation: Two adult fictional characters reconnect after a long journey.')
  })

  it('includes the persisted session summary in the rolling-summary system block', () => {
    const result = assembleContext({
      ...baseInput,
      session: { ...baseInput.session, summary: 'Mira promised to return before dawn.' },
      tokenBudget: 4000,
    })
    const summary = result.blocks.find((block) => block.slot === 'ROLLING_SUMMARY')
    expect(summary?.text).toContain('Mira promised to return before dawn.')
  })

  it('places slot-position lore beside the context block it targets', () => {
    const entry: LorebookEntry = {
      id: 'identity-entry',
      keywords: 'lantern',
      content: '{{position::IDENTITY}}The lantern bears the royal seal.',
      priority: 6,
      scope: 'GLOBAL',
      isEnabled: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    }
    const result = assembleContext({
      ...baseInput,
      recentMessages: [{ role: 'USER', content: 'The lantern is glowing.' }],
      loreEntries: [entry],
      userMessage: 'The lantern is glowing.',
      tokenBudget: 4000,
    })
    const identityBlocks = result.blocks.filter((block) => block.slot === 'IDENTITY')
    expect(identityBlocks).toHaveLength(2)
    expect(identityBlocks[1].text).toContain('The lantern bears the royal seal.')
  })

  it('places depth-position lore in the recent-turn block', () => {
    const entry: LorebookEntry = {
      id: 'depth-entry',
      keywords: 'moon',
      content: '{{depth::0}}Moonlight falls across the courtyard.',
      priority: 7,
      scope: 'GLOBAL',
      isEnabled: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
    }
    const result = assembleContext({
      ...baseInput,
      recentMessages: [{ role: 'USER', content: 'The moon is bright.' }],
      loreEntries: [entry],
      userMessage: 'The moon is bright.',
      tokenBudget: 4000,
    })
    const recent = result.blocks.find((block) => block.slot === 'RECENT_TURNS')
    expect(recent?.text).toContain('[Lorebook] [moon] Moonlight falls across the courtyard.')
    expect(recent?.text).not.toContain('The moon is bright.')
  })
})

describe('buildBlocksWithBudget', () => {
  it('drops lower-priority context before higher-priority context and always keeps the user message last', () => {
    const candidates: Array<{ slot: ContextSlot; text: string; sourceIds: string[] }> = [
      { slot: 'CORPUS', text: 'low priority story corpus with extra words', sourceIds: [] },
      { slot: 'IDENTITY', text: 'character identity', sourceIds: [] },
      { slot: 'USER_MESSAGE', text: 'user request', sourceIds: [] },
    ]
    const budget = estimateTokens(candidates[0].text) + estimateTokens(candidates[2].text)
    const result = buildBlocksWithBudget(candidates, budget)
    expect(result.blocks.map((block) => block.slot)).toEqual(['IDENTITY', 'USER_MESSAGE'])
    expect(result.dropped).toContainEqual({ slot: 'CORPUS', reason: 'budget' })
  })
})
