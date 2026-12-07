import { describe, expect, it } from 'vitest'
import { assembleContext } from '../assembler'
import { buildBlocksWithBudget, estimateTokens } from '../budget'
import type { AssembleInput, ContextSlot } from '../types'
import type { TriggeredLorebookEntry } from '../lorebook'

const baseInput: AssembleInput = {
  character: {
    id: 'char-1',
    name: 'Mira',
    title: 'Wandering Botanist',
    description: 'An observant herbalist who values quiet company.',
    language: 'en',
    personality: 'Calm, thoughtful, perceptive',
    backstory: 'Travels between villages cataloguing medicinal plants.',
    voiceStyle: 'Quiet and direct',
    roleplayInstructions: 'Keep descriptions tactile and deliberate.',
  },
  session: {
    id: 'session-1',
    title: 'A new story',
    mode: 'CHARACTER_FIRST',
    summary: null,
  },
  sceneState: null,
  participants: [],
  recentMessages: [
    { role: 'USER', content: 'First turn' },
    { role: 'ASSISTANT', content: 'The afternoon breeze picks up.' },
  ],
  memories: [],
  loreEntries: [],
  corpusChunks: [],
  userMessage: 'Continue the story',
  intensity: 5,
  tokenBudget: 4000,
}

describe('assembleContext — canonical structure', () => {
  it('keeps canonical slot order and places the user message last', () => {
    const result = assembleContext(baseInput)
    expect(result.blocks.map((block) => block.slot)).toEqual([
      'IDENTITY',
      'RECENT_TURNS',
      'USER_MESSAGE',
    ])
    expect(result.blocks.at(-1)?.slot).toBe('USER_MESSAGE')
  })

  it('assembles all canonical slots in strict order when fully populated', () => {
    const fullInput: AssembleInput = {
      ...baseInput,
      session: {
        ...baseInput.session,
        summary: 'Mira showed the traveler her drying racks in the shed.',
      },
      sceneState: {
        id: 'scene-1',
        sessionId: 'session-1',
        phase: 'BUILD',
        location: 'Old Verandah',
        timeOfDay: 'Dusk',
        intensity: 6,
        presentIds: ['char-1', 'char-user'],
        intimateModeEnabled: true,
        consentConfirmed: true,
        situation: 'Sitting together as the rain begins.',
      },
      memories: [
        {
          id: 'mem-1',
          sessionId: 'session-1',
          characterId: 'char-1',
          content: 'Loves the scent of rain on dry brick.',
          type: 'OBSERVATION',
          importance: 5,
          scope: 'CHARACTER',
          isApproved: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      ],
      corpusChunks: [
        {
          id: 'chunk-1',
          documentId: 'doc-1',
          content: 'Rain washed the silt off the verandah steps.',
          index: 0,
          metadata: {},
        },
      ],
      triggeredLoreEntries: [
        {
          entry: {
            id: 'lore-slot-1',
            name: 'Verandah Flora',
            content: 'Night-blooming jasmine lines the northern railing.',
            keywords: 'jasmine, flora',
            category: 'world',
            priority: 10,
            isEnabled: true,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          matchedKeywords: ['jasmine'],
          relevanceScore: 1,
          priority: 10,
          content: 'Night-blooming jasmine lines the northern railing.',
          injectionPosition: { kind: 'slot', slot: 'LOREBOOK' },
          activationSource: 'message',
          recursiveDepth: 0,
        },
      ],
    }

    const result = assembleContext(fullInput)
    const slotNames = result.blocks.map((block) => block.slot)

    expect(slotNames).toEqual([
      'IDENTITY',
      'SCENE_STATE',
      'ROLLING_SUMMARY',
      'RECENT_TURNS',
      'MEMORIES',
      'LOREBOOK',
      'CORPUS',
      'USER_MESSAGE',
    ])
    expect(result.blocks.at(-1)?.slot).toBe('USER_MESSAGE')
  })
})

describe('assembleContext — cast & user character boundaries', () => {
  it('renders additional cast and enforces user character agency limits', () => {
    const result = assembleContext({
      ...baseInput,
      cast: [
        {
          id: 'char-2',
          name: 'Kavi',
          displayName: 'Uncle Kavi',
          title: 'Village Elder',
          age: 62,
          personality: 'Grumpy but hospitable',
        },
      ],
      userCharacter: {
        id: 'char-user',
        name: 'Niloy',
        displayName: 'Niloy',
        personality: 'Quiet traveler',
        voiceStyle: 'Soft-spoken',
      },
    })

    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')
    expect(identity).toBeDefined()
    expect(identity?.text).toContain('Uncle Kavi (saved character: Kavi)')
    expect(identity?.text).toContain('Character title: Village Elder')
    expect(identity?.text).toContain('User-controlled story character: Niloy')
    expect(identity?.text).toContain('Never write their dialogue, thoughts, feelings')
    expect(identity?.sourceIds).toContain('char-1')
    expect(identity?.sourceIds).toContain('char-2')
    expect(identity?.sourceIds).toContain('char-user')
  })
})

describe('assembleContext — lorebook positioning', () => {
  it('inserts depth lore directly into recent turns without duplicating current user message', () => {
    const depthLore: TriggeredLorebookEntry = {
      entry: {
        id: 'lore-depth-1',
        name: 'Storm Protocol',
        content: 'When thunder rumbles three times, shut the south shutters.',
        keywords: 'thunder',
        category: 'rules',
        priority: 5,
        isEnabled: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      matchedKeywords: ['thunder'],
      relevanceScore: 1,
      priority: 5,
      content: 'When thunder rumbles three times, shut the south shutters.',
      injectionPosition: { kind: 'depth', depth: 0, from: 'end', placement: 'before' },
      activationSource: 'message',
      recursiveDepth: 0,
    }

    const result = assembleContext({
      ...baseInput,
      triggeredLoreEntries: [depthLore],
    })

    const turnsBlock = result.blocks.find((block) => block.slot === 'RECENT_TURNS')
    expect(turnsBlock).toBeDefined()
    expect(turnsBlock?.text).toContain('[Lorebook] [thunder] When thunder rumbles three times')
    expect(turnsBlock?.sourceIds).toContain('lore-depth-1')
  })
})

describe('assembleContext — continuity directives', () => {
  const continuityInput: AssembleInput = {
    ...baseInput,
    character: {
      ...baseInput.character,
      language: 'bn',
    },
  }

  it('omits continuity directives when not provided', () => {
    const result = assembleContext(continuityInput)
    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')
    expect(identity?.text).not.toContain('Language register')
    expect(identity?.text).not.toContain('Relationship tone:')
    expect(identity?.text).not.toContain('Learned habits & traits')
  })

  it('injects language register, relationship tone and learned traits into IDENTITY', () => {
    const result = assembleContext({
      ...continuityInput,
      languageInstructions: 'Write in standard written Bengali (cholitobhasha), avoiding Sadhu verb forms.',
      relationshipTone: 'Warm, teasing, quietly protective.',
      learnedTraits: [
        'Calls the user "Babu"',
        '  dislikes cardamom in tea  ',
        'calls the user "babu"', // duplicate case-insensitive
      ],
    })

    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')
    expect(identity?.text).toContain('Language register (follow exactly):')
    expect(identity?.text).toContain('standard written Bengali (cholitobhasha)')
    expect(identity?.text).toContain('Relationship tone: Warm, teasing, quietly protective.')
    expect(identity?.text).toContain('- Calls the user "Babu"')
    expect(identity?.text).toContain('- dislikes cardamom in tea')
    expect(identity?.text.match(/Calls the user/gi)).toHaveLength(1)
  })

  it('caps learned traits at 12 entries to protect context budget', () => {
    const result = assembleContext({
      ...continuityInput,
      learnedTraits: Array.from({ length: 30 }, (_, index) => `trait-item-${index}`),
    })

    const identity = result.blocks.find((block) => block.slot === 'IDENTITY')
    const matches = identity?.text.match(/^- trait-item-/gm)
    expect(matches).toHaveLength(12)
  })
})

describe('buildBlocksWithBudget', () => {
  it('drops lower-priority context before higher-priority context and always keeps the user message', () => {
    const candidates = [
      { slot: 'CORPUS' as ContextSlot, text: 'low priority story corpus text with extra tokens', sourceIds: [] },
      { slot: 'IDENTITY' as ContextSlot, text: 'character identity', sourceIds: [] },
      { slot: 'USER_MESSAGE' as ContextSlot, text: 'user request', sourceIds: [] },
    ]

    const budget = estimateTokens(candidates[1].text) + estimateTokens(candidates[2].text)
    const result = buildBlocksWithBudget(candidates, budget)

    expect(result.blocks.map((block) => block.slot)).toEqual(['IDENTITY', 'USER_MESSAGE'])
    expect(result.dropped).toContainEqual({ slot: 'CORPUS', reason: 'budget' })
  })

  it('preserves the user message even if budget is tight', () => {
    const candidates = [
      { slot: 'USER_MESSAGE' as ContextSlot, text: 'essential user prompt', sourceIds: [] },
    ]

    const result = buildBlocksWithBudget(candidates, 1)
    expect(result.blocks).toHaveLength(1)
    expect(result.blocks[0]?.slot).toBe('USER_MESSAGE')
  })
})
