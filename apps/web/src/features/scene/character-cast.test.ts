import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  createCharacterCast,
  createInitialCharacterDrafts,
  isValidCharacterDrafts,
} from './character-cast'

describe('new conversation character cast', () => {
  it('connects the cast editor to multi-character session creation', () => {
    const page = readFileSync('src/app/sessions/view/page.tsx', 'utf8')

    expect(page).toContain('useState<CharacterDraft[]>(createInitialCharacterDrafts())')
    expect(page).toContain('createCharacterCast(characters, language, api.createCharacter)')
    expect(page).toContain('characterIds })')
    expect(page).toContain('characters.length >= 4')
  })

  it('starts with two character profiles for a three-person conversation', () => {
    const drafts = createInitialCharacterDrafts()

    expect(drafts).toHaveLength(2)
    expect(new Set(drafts.map((draft) => draft.key)).size).toBe(2)
    expect(drafts.every((draft) => draft.age === '18')).toBe(true)
  })

  it('accepts one to four named character profiles without an adult-only age gate', () => {
    const two = createInitialCharacterDrafts().map((draft, index) => ({ ...draft, name: `Character ${index + 1}` }))
    expect(isValidCharacterDrafts(two)).toBe(true)
    expect(isValidCharacterDrafts([{ ...two[0], key: 'only' }])).toBe(true)
    expect(isValidCharacterDrafts([...two, { ...two[0], key: 'three', name: 'Character 3' }, { ...two[0], key: 'four', name: 'Character 4' }])).toBe(true)
  })

  it('rejects missing names, non-integer or out-of-range ages, an empty cast and more than four profiles', () => {
    const [first, second] = createInitialCharacterDrafts()
    expect(isValidCharacterDrafts([])).toBe(false)
    expect(isValidCharacterDrafts([first, second])).toBe(false)
    expect(isValidCharacterDrafts([{ ...first, name: 'Mira', age: '0' }])).toBe(false)
    expect(isValidCharacterDrafts([{ ...first, name: 'Mira', age: '18.5' }])).toBe(false)
    expect(isValidCharacterDrafts([{ ...first, name: 'Mira', age: '151' }])).toBe(false)
    expect(isValidCharacterDrafts(Array.from({ length: 5 }, (_, index) => ({ ...first, key: String(index), name: `Character ${index}` })))).toBe(false)
  })

  it('allows ages below 18 under the configured 1–150 age range', () => {
    const [first] = createInitialCharacterDrafts()
    expect(isValidCharacterDrafts([{ ...first, name: 'Mira', age: '1' }])).toBe(true)
    expect(isValidCharacterDrafts([{ ...first, name: 'Mira', age: '17' }])).toBe(true)
    expect(isValidCharacterDrafts([{ ...first, name: 'Mira', age: '18' }])).toBe(true)
    expect(isValidCharacterDrafts([{ ...first, name: 'Mira', age: '150' }])).toBe(true)
  })

  it('creates every character profile and returns all IDs for one multi-character session', async () => {
    const drafts = createInitialCharacterDrafts().map((draft, index) => ({
      ...draft,
      name: `Character ${index + 1}`,
      personality: index === 0 ? 'Thoughtful' : '',
    }))
    const createdInputs: Array<{ name: string; age: number; personality?: string; language: string }> = []
    const ids = await createCharacterCast(drafts, 'en', async (input) => {
      createdInputs.push(input)
      return { id: `character-${createdInputs.length}` }
    })

    expect(ids).toEqual(['character-1', 'character-2'])
    expect(createdInputs).toEqual([
      { name: 'Character 1', age: 18, personality: 'Thoughtful', language: 'en' },
      { name: 'Character 2', age: 18, language: 'en' },
    ])
  })
})
