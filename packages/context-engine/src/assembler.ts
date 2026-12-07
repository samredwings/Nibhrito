import type {
  AssembleInput,
  ContextBundle,
  ContextSlot,
} from './types'
import type { ContextBlockCandidate } from './budget'
import { rankMemories } from './ranking'
import { triggerLorebook, type TriggeredLorebookEntry } from './lorebook'
import { buildBlocksWithBudget } from './budget'

const CONTEXT_SLOT_NAMES = new Set<ContextSlot>([
  'IDENTITY',
  'SCENE_STATE',
  'RECENT_TURNS',
  'ROLLING_SUMMARY',
  'MEMORIES',
  'LOREBOOK',
  'CORPUS',
  'USER_MESSAGE',
])

const MAX_LEARNED_TRAITS = 12

function loreText(entry: TriggeredLorebookEntry): string {
  const keywords = entry.matchedKeywords.length > 0 ? `[${entry.matchedKeywords.join(', ')}] ` : ''
  return `${keywords}${entry.content}`
}

/**
 * Learned traits are advisory text, not records: trim, drop empties, de-duplicate
 * case-insensitively, and cap the count so they cannot crowd out the transcript.
 */
function normalizeLearnedTraits(
  traits: ReadonlyArray<string> | null | undefined
): string[] {
  if (!traits || traits.length === 0) return []

  const seen = new Set<string>()
  const normalized: string[] = []

  for (const trait of traits) {
    if (typeof trait !== 'string') continue
    const value = trait.trim().replace(/\s+/g, ' ')
    if (!value) continue
    const key = value.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    normalized.push(value)
    if (normalized.length >= MAX_LEARNED_TRAITS) break
  }

  return normalized
}

function recentTurnsWithDepthLore(
  messages: AssembleInput['recentMessages'],
  lore: TriggeredLorebookEntry[],
  currentUserMessage: string
): { text: string; sourceIds: string[] } {
  const lines: string[] = []
  const sourceIds: string[] = []
  const before = new Map<number, TriggeredLorebookEntry[]>()
  const after = new Map<number, TriggeredLorebookEntry[]>()
  const unanchored: TriggeredLorebookEntry[] = []

  for (const item of lore) {
    if (item.injectionPosition.kind !== 'depth') continue
    if (messages.length === 0) {
      unanchored.push(item)
      continue
    }

    const position = item.injectionPosition
    const index = position.from === 'end'
      ? messages.length - 1 - position.depth
      : position.depth

    if (index < 0 || index >= messages.length) {
      unanchored.push(item)
      continue
    }

    const bucket = position.placement === 'before' ? before : after
    const entries = bucket.get(index) ?? []
    entries.push(item)
    bucket.set(index, entries)
  }

  const appendEntries = (items: TriggeredLorebookEntry[]) => {
    for (const item of items) {
      lines.push(`[Lorebook] ${loreText(item)}`)
      sourceIds.push(item.entry.id)
    }
  }

  messages.forEach((message, index) => {
    appendEntries(before.get(index) ?? [])
    const isCurrentUserMessage =
      index === messages.length - 1 &&
      message.role.toUpperCase() === 'USER' &&
      message.content === currentUserMessage
    if (!isCurrentUserMessage) {
      const prefix = message.participantName ? `${message.participantName}: ` : `${message.role}: `
      lines.push(prefix + message.content)
    }
    appendEntries(after.get(index) ?? [])
  })

  appendEntries(unanchored)

  return { text: lines.join('\n'), sourceIds }
}

export function assembleContext(input: AssembleInput): ContextBundle {
  const candidateBlocks: ContextBlockCandidate[] = []

  // 1. Identity
  const learnedTraits = normalizeLearnedTraits(input.learnedTraits)

  const identityParts = [
    `Character: ${input.character.name}`,
    input.character.title ? `Character title: ${input.character.title}` : '',
    input.character.description ? `Character summary: ${input.character.description}` : '',
    input.character.age ? `Age: ${input.character.age}` : '',
    input.character.gender ? `Gender: ${input.character.gender}` : '',
    input.character.pronouns ? `Pronouns: ${input.character.pronouns}` : '',
    input.character.species ? `Species: ${input.character.species}` : '',
    input.character.occupation ? `Occupation: ${input.character.occupation}` : '',
    input.character.appearance ? `Appearance: ${input.character.appearance}` : '',
    input.character.personality ? `Personality: ${input.character.personality}` : '',
    input.character.backstory ? `Backstory: ${input.character.backstory}` : '',
    input.character.scenario ? `Character scenario: ${input.character.scenario}` : '',
    input.character.greeting ? `Opening greeting (voice and first-contact reference): ${input.character.greeting}` : '',
    input.character.exampleDialogue ? `Example dialogue (style reference; do not speak for the user):\n${input.character.exampleDialogue}` : '',
    input.character.keyMemories ? `Character key memories: ${input.character.keyMemories}` : '',
    input.character.tags?.length ? `Character tags: ${input.character.tags.join(', ')}` : '',
    input.character.voiceStyle ? `Voice: ${input.character.voiceStyle}` : '',
    input.character.roleplayInstructions ? `Roleplay direction:\n${input.character.roleplayInstructions}` : '',
    `Language: ${input.character.language}`,
    `Intensity: ${input.intensity}/10`,
    input.languageInstructions ? `Language register (follow exactly):\n${input.languageInstructions}` : '',
    input.relationshipTone ? `Relationship tone: ${input.relationshipTone}` : '',
    learnedTraits.length > 0
      ? `Learned habits & traits (approved, persistent):\n${learnedTraits.map((trait) => `- ${trait}`).join('\n')}`
      : '',
    input.session.mode === 'ENSEMBLE_FIRST' ? 'Story format: ensemble-first; portray the saved cast as distinct, active characters.' : '',
  ].filter(Boolean)

  const additionalCast = (input.cast ?? [])
    .filter((member) => member.id !== input.character.id)
    .map((member) => [
      `${member.displayName && member.displayName !== member.name ? member.displayName : member.name} (saved character: ${member.name})`,
      member.title ? `Character title: ${member.title}` : '',
      member.description ? `Character summary: ${member.description}` : '',
      member.age ? `Age: ${member.age}` : '',
      member.gender ? `Gender: ${member.gender}` : '',
      member.pronouns ? `Pronouns: ${member.pronouns}` : '',
      member.species ? `Species: ${member.species}` : '',
      member.occupation ? `Occupation: ${member.occupation}` : '',
      member.appearance ? `Appearance: ${member.appearance}` : '',
      member.personality ? `Personality: ${member.personality}` : '',
      member.backstory ? `Backstory: ${member.backstory}` : '',
      member.scenario ? `Character scenario: ${member.scenario}` : '',
      member.greeting ? `Opening greeting reference: ${member.greeting}` : '',
      member.exampleDialogue ? `Example dialogue (style reference):\n${member.exampleDialogue}` : '',
      member.keyMemories ? `Character key memories: ${member.keyMemories}` : '',
      member.tags?.length ? `Character tags: ${member.tags.join(', ')}` : '',
      member.voiceStyle ? `Voice: ${member.voiceStyle}` : '',
      member.roleplayInstructions ? `Roleplay direction:\n${member.roleplayInstructions}` : '',
      member.language ? `Language: ${member.language}` : '',
    ].filter(Boolean).join('\n'))

  if (additionalCast.length > 0) {
    identityParts.push(
      `Additional saved cast members (use their existing profiles; keep each character distinct and consistent):\n${additionalCast.join('\n\n')}`
    )
  }

  if (input.userCharacter) {
    const userCharacter = input.userCharacter
    identityParts.push([
      `User-controlled story character: ${userCharacter.displayName || userCharacter.name} (saved default user profile: ${userCharacter.name})`,
      userCharacter.age ? `Age: ${userCharacter.age}` : '',
      userCharacter.gender ? `Gender: ${userCharacter.gender}` : '',
      userCharacter.personality ? `Personality: ${userCharacter.personality}` : '',
      userCharacter.backstory ? `Backstory: ${userCharacter.backstory}` : '',
      userCharacter.voiceStyle ? `Voice: ${userCharacter.voiceStyle}` : '',
      userCharacter.roleplayInstructions ? `Roleplay direction: ${userCharacter.roleplayInstructions}` : '',
      'This character belongs to the user. Never write their dialogue, thoughts, feelings, decisions, consent, or actions. Let the user control this character and leave their next move open.',
    ].filter(Boolean).join('\n'))
  }

  candidateBlocks.push({
    slot: 'IDENTITY',
    text: identityParts.join('\n'),
    sourceIds: [
      input.character.id,
      ...(input.cast ?? []).filter((member) => member.id !== input.character.id).map((member) => member.id),
      ...(input.userCharacter ? [input.userCharacter.id] : []),
    ],
  })

  // 2. Scene State
  if (input.sceneState) {
    const sceneParts = [
      `Scene: ${input.sceneState.phase}`,
      input.sceneState.location ? `Location: ${input.sceneState.location}` : '',
      input.sceneState.intimateModeEnabled && input.sceneState.consentConfirmed && input.sceneState.situation
        ? `User-written situation: ${input.sceneState.situation}`
        : '',
      input.sceneState.timeOfDay ? `Time: ${input.sceneState.timeOfDay}` : '',
      `Intensity: ${input.sceneState.intensity}/10`,
      `Present: ${input.sceneState.presentIds.length} character(s)`,
      input.sceneState.intimateModeEnabled && input.sceneState.consentConfirmed
        ? 'Interactive scene engine: active; fictional adults only; user-confirmed consensual roleplay.'
        : '',
      input.sceneState.intimateModeEnabled && input.sceneState.consentConfirmed
        ? `Consent: explicitly confirmed\nCurrent phase: ${input.sceneState.phase}\nIntensity: ${input.sceneState.intensity}/10\nAdvance phases only when the user explicitly advances the scene; respect boundaries and allow immediate aftercare.`
        : '',
    ].filter(Boolean)

    candidateBlocks.push({
      slot: 'SCENE_STATE',
      text: sceneParts.join('\n'),
      sourceIds: [input.sceneState.id],
    })
  }

  // 3. Session Summary. The route passes the persisted session.summary here.
  if (input.session.summary) {
    candidateBlocks.push({
      slot: 'ROLLING_SUMMARY',
      text: `Session summary: ${input.session.summary}`,
      sourceIds: [input.session.id],
    })
  }

  // 4. Recent messages, with depth-position lore inserted around the intended turn.
  // Keep the current turn in the depth-lore timeline, but do not repeat it in
  // the history block: the API sends it separately as the provider's user turn.
  const promptMessages = [...input.recentMessages]
  const lastMessage = promptMessages[promptMessages.length - 1]
  if (
    !lastMessage ||
    lastMessage.role.toUpperCase() !== 'USER' ||
    lastMessage.content !== input.userMessage
  ) {
    promptMessages.push({ role: 'USER', content: input.userMessage })
  }

  const triggered = input.triggeredLoreEntries ?? triggerLorebook(
    input.loreEntries,
    promptMessages,
    { maxResults: 5 }
  )

  const depthLore = triggered.filter((item) => item.injectionPosition.kind === 'depth')
  const recent = promptMessages.length > 0 || depthLore.length > 0
    ? recentTurnsWithDepthLore(promptMessages, depthLore, input.userMessage)
    : { text: '', sourceIds: [] as string[] }

  if (recent.text) {
    candidateBlocks.push({
      slot: 'RECENT_TURNS',
      text: `Recent conversation:\n${recent.text}`,
      sourceIds: recent.sourceIds,
    })
  }

  // 5. Memories (ranked)
  if (input.memories.length > 0) {
    const rankingInputs = input.memories.map((memory) => ({
      memory,
      sessionId: input.session.id,
      characterId: input.character.id,
      query: input.userMessage,
      currentTimestamp: new Date(),
    }))

    const ranked = rankMemories(rankingInputs, 8)
    if (ranked.length > 0) {
      const memoryTexts = ranked
        .map((r) => `[${r.memory.type}] ${r.memory.content}`)
        .join('\n')

      candidateBlocks.push({
        slot: 'MEMORIES',
        text: `Relevant memories:\n${memoryTexts}`,
        sourceIds: ranked.map((r) => r.memory.id),
      })
    }
  }

  // 6. Lorebook. Entries may target a canonical context slot or a turn depth.
  const slotLore = triggered.filter((item) => item.injectionPosition.kind === 'slot')
  for (const item of slotLore) {
    const requestedSlot = item.injectionPosition.kind === 'slot'
      ? item.injectionPosition.slot as ContextSlot
      : 'LOREBOOK'
    const slot = CONTEXT_SLOT_NAMES.has(requestedSlot) && requestedSlot !== 'USER_MESSAGE'
      ? requestedSlot
      : 'LOREBOOK'
    candidateBlocks.push({
      slot,
      text: `Lorebook context:\n${loreText(item)}`,
      sourceIds: [item.entry.id],
      injectionPosition: item.injectionPosition,
    })
  }

  // 7. Corpus Chunks
  if (input.corpusChunks.length > 0) {
    const corpusTexts = input.corpusChunks
      .map((c) => c.content)
      .join('\n\n')

    candidateBlocks.push({
      slot: 'CORPUS',
      text: `Story context:\n${corpusTexts}`,
      sourceIds: input.corpusChunks.map((c) => c.id),
    })
  }

  // 8. User Message
  candidateBlocks.push({
    slot: 'USER_MESSAGE',
    text: `User: ${input.userMessage}`,
    sourceIds: [],
  })

  const slotOrder: Record<ContextSlot, number> = {
    IDENTITY: 0,
    SCENE_STATE: 1,
    ROLLING_SUMMARY: 2,
    RECENT_TURNS: 3,
    MEMORIES: 4,
    LOREBOOK: 5,
    CORPUS: 6,
    USER_MESSAGE: 7,
  }
  const orderedCandidates = candidateBlocks
    .map((candidate, index) => ({ candidate, index }))
    .sort((a, b) =>
      slotOrder[a.candidate.slot] - slotOrder[b.candidate.slot] ||
      a.index - b.index
    )
    .map(({ candidate }) => candidate)

  const { blocks, dropped } = buildBlocksWithBudget(orderedCandidates, input.tokenBudget)

  return {
    blocks,
    totalTokens: blocks.reduce((sum, block) => sum + block.tokens, 0),
    dropped,
  }
}
