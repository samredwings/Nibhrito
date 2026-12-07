export const CREATE_FROM_STORY = '__create_from_story__'

export interface StoryCharacterDraft {
  name: string
  age?: number
  gender?: string
  personality?: string
  backstory?: string
  voiceStyle?: string
}

export interface SavedCharacterOption {
  id: string
  name: string
  isDefaultUser?: boolean
}

export type StoryCharacterAssignment =
  | { kind: 'CREATE'; storyCharacter: StoryCharacterDraft }
  | { kind: 'SAVED'; storyCharacter: StoryCharacterDraft; savedCharacter: SavedCharacterOption }
  | { kind: 'USER'; storyCharacter: StoryCharacterDraft; savedCharacter: SavedCharacterOption }

export function resolveStoryCastChoices(
  storyCharacters: StoryCharacterDraft[],
  choices: Record<number, string>,
  savedCharacters: SavedCharacterOption[],
): StoryCharacterAssignment[] {
  if (storyCharacters.length === 0) throw new Error('Analyze the story to find its characters first.')

  const assignments: StoryCharacterAssignment[] = []
  const usedSavedIds = new Set<string>()
  let userCharacterCount = 0

  storyCharacters.forEach((storyCharacter, index) => {
    const selectedId = choices[index] || CREATE_FROM_STORY
    if (selectedId === CREATE_FROM_STORY) {
      assignments.push({ kind: 'CREATE', storyCharacter })
      return
    }

    const savedCharacter = savedCharacters.find((character) => character.id === selectedId)
    if (!savedCharacter) throw new Error(`The selected saved character for ${storyCharacter.name} is no longer available.`)

    if (savedCharacter.isDefaultUser) {
      userCharacterCount += 1
      if (userCharacterCount > 1) throw new Error('The default user character can represent only one story character.')
      assignments.push({ kind: 'USER', storyCharacter, savedCharacter })
      return
    }

    if (usedSavedIds.has(savedCharacter.id)) {
      throw new Error('A saved character can only be assigned to one story character.')
    }
    usedSavedIds.add(savedCharacter.id)
    assignments.push({ kind: 'SAVED', storyCharacter, savedCharacter })
  })


  return assignments
}

export function createInitialStoryCastChoices(
  storyCharacters: StoryCharacterDraft[],
  savedCharacters: SavedCharacterOption[],
  preferredCharacterIds: string[],
): Record<number, string> {
  const preferredIds = new Set(preferredCharacterIds)
  const usedIds = new Set<string>()
  const choices: Record<number, string> = {}

  storyCharacters.forEach((storyCharacter, index) => {
    const storyName = storyCharacter.name.trim().toLocaleLowerCase()
    const match = savedCharacters.find((saved) =>
      preferredIds.has(saved.id)
      && !saved.isDefaultUser
      && !usedIds.has(saved.id)
      && saved.name.trim().toLocaleLowerCase() === storyName,
    )
    if (!match) return
    choices[index] = match.id
    usedIds.add(match.id)
  })

  return choices
}
