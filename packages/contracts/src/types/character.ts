export interface Character {
  id: string
  name: string
  title?: string | null
  description?: string | null
  age?: number | null
  gender?: string | null
  pronouns?: string | null
  species?: string | null
  occupation?: string | null
  appearance?: string | null
  personality?: string | null
  backstory?: string | null
  scenario?: string | null
  greeting?: string | null
  exampleDialogue?: string | null
  keyMemories?: string | null
  tags: string[]
  voiceStyle?: string | null
  roleplayInstructions?: string | null
  language: string
  isTemplate: boolean
  isDefaultUser: boolean
  createdAt: Date
  updatedAt: Date
}

export interface CharacterCreateInput {
  name: string
  title?: string
  description?: string
  age?: number
  gender?: string
  pronouns?: string
  species?: string
  occupation?: string
  appearance?: string
  personality?: string
  backstory?: string
  scenario?: string
  greeting?: string
  exampleDialogue?: string
  keyMemories?: string
  tags?: string[]
  portraitUrl?: string | null
  voiceStyle?: string
  roleplayInstructions?: string
  language?: string
  isTemplate?: boolean
}

export type CharacterUpdateInput = Partial<CharacterCreateInput>

export interface VisualProfile {
  id: string
  characterId: string
  referenceUrl?: string | null
  portraitUrl?: string | null
  notes?: string | null
}
