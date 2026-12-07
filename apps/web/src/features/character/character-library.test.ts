import { describe, expect, it } from 'vitest'
import { getPrivateLibraryCharacters } from './character-library'

describe('getPrivateLibraryCharacters', () => {
  it('keeps saved roleplay profiles separate from the implicit user character', () => {
    const characters = [
      { id: 'user', name: 'You', isDefaultUser: true, language: 'en' },
      { id: 'mira', name: 'Mira', isDefaultUser: false, language: 'en' },
      { id: 'rafi', name: 'Rafi', language: 'en' },
    ]

    expect(getPrivateLibraryCharacters(characters).map((character) => character.id)).toEqual(['mira', 'rafi'])
  })
})
