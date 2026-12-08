export interface CharacterDraft {
  key: string
  name: string
  personality: string
}

export interface CharacterCreateInput {
  name: string
  personality?: string
  language: string
}

export function createInitialCharacterDrafts(): CharacterDraft[] {
  return [1, 2].map((number) => ({
    key: `character-${number}`,
    name: '',
    personality: '',
  }))
}

export function isValidCharacterDrafts(drafts: readonly CharacterDraft[]): boolean {
  return drafts.length >= 1 && drafts.length <= 4 && drafts.every((draft) => {
    return draft.name.trim().length > 0
  })
}

export async function createCharacterCast<T extends { id: string }>(
  drafts: readonly CharacterDraft[],
  language: string,
  createCharacter: (input: CharacterCreateInput) => Promise<T>,
): Promise<string[]> {
  if (!isValidCharacterDrafts(drafts)) {
    throw new Error('Add one to four named character profiles.')
  }

  const created = await Promise.all(drafts.map((draft) => createCharacter({
    name: draft.name.trim(),
    personality: draft.personality.trim() || undefined,
    language,
  })))
  return created.map((character) => character.id)
}
