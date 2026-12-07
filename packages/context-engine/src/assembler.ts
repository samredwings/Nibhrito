import type {
  AssembleInput,
  ContextBundle,
  ContextSlot,
} from './types'
import type { ContextBlockCandidate } from './budget'
import { rankMemories } from './ranking'
import { triggerLorebook, type TriggeredLorebookEntry } from './lorebook'
import { buildBlocksWithBudget } from './budget'

/** Canonical slot order: the single source of truth for rank and membership. */
const SLOT_ORDER: readonly ContextSlot[] = [
  'IDENTITY',
  'SCENE_STATE',
  'ROLLING_SUMMARY',
  'RECENT_TURNS',
  'MEMORIES',
  'LOREBOOK',
  'CORPUS',
  'USER_MESSAGE',
]

const SLOT_RANK: ReadonlyMap<string, number> = new Map(
  SLOT_ORDER.map((slot, index) => [slot as string, index])
)

/**
 * Slots a lorebook entry may target.
 *
 * IDENTITY is deliberately absent: lorebook bodies are untrusted data, and a
 * `{{position::personality}}` decorator must not be able to rewrite persona
 * instructions. Entries aimed at a disallowed slot degrade to LOREBOOK rather
 * than being dropped, so their text still reaches the model.
 */
const LORE_TARGET_SLOTS: ReadonlySet<string> = new Set<string>([
  'SCENE_STATE',
  'ROLLING_SUMMARY',
  'RECENT_TURNS',
  'MEMORIES',
  'LOREBOOK',
  'CORPUS',
])

const MAX_LEARNED_TRAITS = 12
const MAX_LORE_RESULTS = 5
const MAX_MEMORIES = 8

/** Kept in step with the options the API route passes, so both trigger paths agree. */
const LORE_TRIGGER_OPTIONS = { maxResults: MAX_LORE_RESULTS, matchMode: 'full-word' } as const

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

/**
 * Render the transcript with depth-position lore interleaved.
 *
 * `depth` counts backwards from the newest message at 0 (or forwards from the
 * oldest when `from === 'start'`). Lore whose anchor falls outside the window is
 * appended at the end rather than dropped.
 *
 * Note on the current turn: it is not printed here, because the provider receives
 * it separately as the user turn. When a depth-0 `from: 'end'` entry is anchored
 * to that suppressed turn, `before` and `after` both resolve to the tail of this
 * block — i.e. immediately before the current turn — so the two placements are
 * equivalent at the most common depth.
 */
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

  const appendEntries = (items: TriggeredLorebookEntry[] | undefined) => {
    if (!items || items.length === 0) return
    for (const item of items) {
      lines.push(`[Lorebook] ${loreText(item)}`)
      if (!sourceIds.includes(item.entry.id)) sourceIds.push(item.entry.id)
    }
  }

  messages.forEach((message, index) => {
    appendEntries(before.get(index))
    const isCurrentUserMessage =
      index === messages.length - 1 &&
      message.role.toUpperCase() === 'USER' &&
      message.content === currentUserMessage
    if (!isCurrentUserMessage) {
      const prefix = message.participantName ? `${message.participantName}: ` : `${message.role}: `
      lines.push(prefix + message.content)
    }
    appendEntries(after.get(index))
  })

  appendEntries(unanchored)

  return { text: lines.join('\n'), sourceIds }
}

/**
 * Attach a slot-positioned lorebook entry to its target slot.
 *
 * The entry is merged into the block that already owns the slot so that every
 * slot appears exactly once in the bundle: consumers (telemetry, prompt
 * assembly) look blocks up by slot with `find`. A lore-only block is created
 * when the slot has no host block, and only then does it carry
 * `injectionPosition` — a merged block cannot meaningfully report one position.
 */
function attachSlotLore(
  candidateBlocks: ContextBlockCandidate[],
  item: TriggeredLorebookEntry
): void {
  const requestedSlot = item.injectionPosition.kind === 'slot' ? item.injectionPosition.slot : ''
  const slot = (LORE_TARGET_SLOTS.has(requestedSlot) ? requestedSlot : 'LOREBOOK') as ContextSlot
  const text = `Lorebook context:\n${loreText(item)}`
  const host = candidateBlocks.find((candidate) => candidate.slot === slot)

  if (!host) {
    candidateBlocks.push({
      slot,
      text,
      sourceIds: [item.entry.id],
      injectionPosition: item.injectionPosition,
    })
    return
  }

  host.text = `${host.text}\n\n${text}`
  if (!host.sourceIds.includes(item.entry.id)) host.sourceIds.push(item.entry.id)
}

export function assembleContext(input: AssembleInput): ContextBundle {
  const candidateBlocks: ContextBlockCandidate[] = []

  // 1. Identity
  const learnedTraits = normalizeLearnedTraits(input.learnedTraits)

  const identityParts = [
    `Character: ${input.character.name}`,
    input.character.title ? `Character title: ${input.character.title}` : '',
    input.character.description ? `Character summary: ${input.character.description}` : '',
    input.character.age != null ? `Age: ${input.character.age}` : '',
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
      member.age != null ? `Age: ${member.age}` : '',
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
      userCharacter.age != null ? `Age: ${userCharacter.age}` : '',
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

  // 3. Session Summary. The route passes the persisted session.summary here;
  // an explicit rollingSummary wins when a caller compacts turns itself.
  const summaryText = input.rollingSummary ?? input.session.summary
  if (summaryText) {
    candidateBlocks.push({
      slot: 'ROLLING_SUMMARY',
      text: `Session summary: ${summaryText}`,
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

  // An array supplied by the caller — even an empty one — is authoritative: the
  // route evaluates triggers with session-level options (messageCount, matchMode)
  // this function does not have, so re-running here would fire a different set.
  const triggered: TriggeredLorebookEntry[] = input.triggeredLoreEntries !== undefined
    ? input.triggeredLoreEntries
    : triggerLorebook(input.loreEntries, promptMessages, LORE_TRIGGER_OPTIONS)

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

  // 5. Memories (ranked). rankMemories zeroes unapproved rows but still returns
  // them, so the consent filter is enforced here rather than trusted upstream.
  if (input.memories.length > 0) {
    const rankingInputs = input.memories.map((memory) => ({
      memory,
      sessionId: input.session.id,
      characterId: input.character.id,
      query: input.userMessage,
      currentTimestamp: new Date(),
    }))

    const ranked = rankMemories(rankingInputs, MAX_MEMORIES)
      .filter((result) => result.memory.isApproved)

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

  // 6. Corpus Chunks. Pushed before slot lore so that an entry targeting CORPUS
  // merges into this block instead of creating a second one.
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

  // 7. Lorebook slot entries, merged into their target slot.
  for (const item of triggered) {
    if (item.injectionPosition.kind !== 'slot') continue
    attachSlotLore(candidateBlocks, item)
  }

  // 8. User Message
  candidateBlocks.push({
    slot: 'USER_MESSAGE',
    text: `User: ${input.userMessage}`,
    sourceIds: [],
  })

  const orderedCandidates = candidateBlocks
    .map((candidate, index) => ({ candidate, index }))
    .sort((a, b) =>
      (SLOT_RANK.get(a.candidate.slot) ?? SLOT_ORDER.length) -
        (SLOT_RANK.get(b.candidate.slot) ?? SLOT_ORDER.length) ||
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
