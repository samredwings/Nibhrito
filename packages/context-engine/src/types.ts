import type { Memory, LorebookEntry, CorpusChunk, SceneState, SessionParticipant } from '@nibhrito/contracts'
import type { LorebookInjectionPosition, TriggeredLorebookEntry } from './lorebook'

export type ContextSlot =
  | 'IDENTITY'
  | 'SCENE_STATE'
  | 'RECENT_TURNS'
  | 'ROLLING_SUMMARY'
  | 'MEMORIES'
  | 'LOREBOOK'
  | 'CORPUS'
  | 'USER_MESSAGE'

export interface ContextBlock {
  slot: ContextSlot
  text: string
  tokens: number
  sourceIds: string[]
  injectionPosition?: LorebookInjectionPosition
}

export interface DroppedBlock {
  slot: ContextSlot
  reason: 'budget' | 'empty'
}

export interface ContextBundle {
  blocks: ContextBlock[]
  totalTokens: number
  dropped: DroppedBlock[]
}

export interface AssembleInput {
  character: {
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
    tags?: string[] | null
    voiceStyle?: string | null
    roleplayInstructions?: string | null
    language: string
  }
  session: {
    id: string
    title: string
    mode: string
    summary?: string | null
    /** Optional: session-level language override, e.g. 'bn'. */
    language?: string | null
  }
  sceneState?: SceneState | null
  participants: SessionParticipant[]
  userCharacter?: {
    id: string
    name: string
    displayName?: string | null
    age?: number | null
    gender?: string | null
    personality?: string | null
    backstory?: string | null
    voiceStyle?: string | null
    roleplayInstructions?: string | null
  } | null
  cast?: Array<{
    id: string
    name: string
    displayName?: string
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
    tags?: string[] | null
    voiceStyle?: string | null
    roleplayInstructions?: string | null
    language?: string
  }>
  recentMessages: Array<{
    role: string
    content: string
    participantName?: string
  }>
  rollingSummary?: string | null
  memories: Memory[]
  loreEntries: LorebookEntry[]
  triggeredLoreEntries?: TriggeredLorebookEntry[]
  corpusChunks: CorpusChunk[]
  userMessage: string
  intensity: number
  tokenBudget: number
  /** Exact-output instructions for the character's language/register (e.g. Bengali cholitobhasha). */
  languageInstructions?: string | null
  /** One-line description of where the relationship currently stands. */
  relationshipTone?: string | null
  /** Approved, persistent behaviours or habits learned about this character. */
  learnedTraits?: ReadonlyArray<string> | null
}
