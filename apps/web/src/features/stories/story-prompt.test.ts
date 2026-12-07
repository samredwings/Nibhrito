import { describe, expect, it } from 'vitest'
import { buildGeneratedStoryPrompt, buildImportedStoryPrompt, MAX_STORY_SOURCE_CHARACTERS } from './story-prompt'

const cast = [{ id: 'mira', name: 'Mira' }, { id: 'rafi', name: 'Rafi' }]

describe('story prompts', () => {
  it('builds a generation request around the selected saved characters', () => {
    const prompt = buildGeneratedStoryPrompt({
      title: 'The Lantern Archive',
      genre: 'Mystery',
      setting: 'A rain-soaked archive in old Dhaka',
      tone: 'Atmospheric and hopeful',
      premise: 'A missing ledger reveals a secret both friends have been avoiding.',
      narration: 'Third person',
      characters: cast,
      userCharacterName: 'Mira',
    })

    expect(prompt).toContain('The Lantern Archive')
    expect(prompt).toContain('Mystery')
    expect(prompt).toContain('A rain-soaked archive in old Dhaka')
    expect(prompt).toContain('Mira and Rafi')
    expect(prompt).toContain('already saved')
    expect(prompt).toContain('opening scene')
    expect(prompt).toContain('missing ledger')
    expect(prompt).toContain('The user is playing Mira')
    expect(prompt).toContain('never write their dialogue')
  })

  it('preserves imported story text and asks the model to continue rather than restart', () => {
    const imported = 'The ferry reached the far bank just before dawn.\nMira kept the brass key hidden.'
    const prompt = buildImportedStoryPrompt({
      title: 'The Far Bank',
      importedText: imported,
      characters: cast,
    })

    expect(prompt).toContain(imported)
    expect(prompt).toContain('The Far Bank')
    expect(prompt).toContain('Rafi')
    expect(prompt).toContain('continue')
    expect(prompt).toContain('do not restart')
  })

  it('rejects empty imported stories and source text beyond the supported limit', () => {
    expect(() => buildImportedStoryPrompt({ title: 'Empty', importedText: '  ', characters: cast })).toThrow(/story text/i)
    expect(() => buildImportedStoryPrompt({ title: 'Too long', importedText: 'x'.repeat(MAX_STORY_SOURCE_CHARACTERS + 1), characters: cast })).toThrow(/17,000/)
  })
})
