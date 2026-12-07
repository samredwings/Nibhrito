import { describe, expect, it } from 'vitest'
import {
  buildRelationshipPromptTone,
  calculateRelationshipProgression,
  formatLearnedTraitsForPrompt,
  generateEnsembleScenario,
} from './index'

describe('relationship progression', () => {
  const initial = {
    characterId: 'character-1',
    targetId: 'user',
    affinity: 0,
    intimacyLevel: 0,
    trustLevel: 0,
    milestones: ['met'],
  }

  it('clamps affinity and derived levels to their supported ranges', () => {
    const positive = calculateRelationshipProgression(initial, 500)
    const negative = calculateRelationshipProgression(initial, -500)

    expect(positive).toMatchObject({ affinity: 100, intimacyLevel: 10, trustLevel: 10 })
    expect(negative).toMatchObject({ affinity: -100, intimacyLevel: 0, trustLevel: 0 })
  })

  it('adds a new milestone once without mutating the original state', () => {
    const next = calculateRelationshipProgression(initial, 10, 'shared-secret')

    expect(next.milestones).toEqual(['met', 'shared-secret'])
    expect(calculateRelationshipProgression(next, 0, 'shared-secret').milestones)
      .toEqual(['met', 'shared-secret'])
    expect(initial.milestones).toEqual(['met'])
  })

  it('selects a tone consistent with relationship affinity', () => {
    expect(buildRelationshipPromptTone({ ...initial, affinity: 60 })).toContain('Friendly')
    expect(buildRelationshipPromptTone({ ...initial, affinity: -30 })).toContain('Guarded')
    expect(buildRelationshipPromptTone({ ...initial, intimacyLevel: 8 })).toContain('Intimate')
  })

  it('includes only approved learned traits in the prompt', () => {
    const prompt = formatLearnedTraitsForPrompt([
      { id: '1', characterId: 'c1', category: 'PET_NAME', value: 'sunshine', isApproved: true },
      { id: '2', characterId: 'c1', category: 'HABIT', value: 'unapproved habit', isApproved: false },
    ])

    expect(prompt).toContain('sunshine')
    expect(prompt).not.toContain('unapproved habit')
    expect(formatLearnedTraitsForPrompt([])).toBe('')
  })

  it('preserves cast order in ensemble directions and turn order', () => {
    const result = generateEnsembleScenario([
      { id: 'a', name: 'Asha', role: 'lead' },
      { id: 'b', name: 'Rafi', role: 'friend' },
    ], 'A rainy evening')

    expect(result.initialTurnOrder).toEqual(['a', 'b'])
    expect(result.openingDirections).toContain('Asha, Rafi')
    expect(result.openingDirections).toContain('A rainy evening')
  })
})
