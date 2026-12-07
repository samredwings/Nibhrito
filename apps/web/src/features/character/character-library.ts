import type { CharacterSummary } from '../../lib/api'

export function getPrivateLibraryCharacters(characters: CharacterSummary[]): CharacterSummary[] {
  return characters.filter((character) => !character.isDefaultUser)
}
