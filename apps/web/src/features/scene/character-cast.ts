export interface CharacterDraft {
  key: string
  name: string
  age: string
  personality: string
}

export interface CharacterCreateInput {
  name: string
  age: number
  personality?: string
  language: string
}

export function createInitialCharacterDrafts(): CharacterDraft[] {
  return [1, 2].map((number) => ({
    key: `character-${number}`,
    name: '',
    age: '18',
    personality: '',
  }))
}

export function isValidCharacterDrafts(drafts: readonly CharacterDraft[]): boolean {
  return drafts.length >= 1 && drafts.length <= 4 && drafts.every((draft) => {
    const age = Number(draft.age)
    return draft.name.trim().length > 0 && Number.isInteger(age) && age >= 1 && age <= 150
  })
}

export async function createCharacterCast<T extends { id: string }>(
  drafts: readonly CharacterDraft[],
  language: string,
  createCharacter: (input: CharacterCreateInput) => Promise<T>,
): Promise<string[]> {
  if (!isValidCharacterDrafts(drafts)) {
    throw new Error('Add one to four named character profiles with ages from 1 to 150.')
  }

  const created = await Promise.all(drafts.map((draft) => createCharacter({
    name: draft.name.trim(),
    age: Number(draft.age),
    personality: draft.personality.trim() || undefined,
    language,
  })))
  return created.map((character) => character.id)
}
