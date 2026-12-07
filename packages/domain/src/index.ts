export interface RelationshipState {
  characterId: string
  targetId: string // user or another character
  affinity: number // -100 to 100
  intimacyLevel: number // 0 to 10
  trustLevel: number // 0 to 10
  milestones: string[]
}

/**
 * Computes relationship progression (F-16) and derives dynamic prompt tone adjustments.
 */
export function calculateRelationshipProgression(
  current: RelationshipState,
  deltaAffinity: number,
  newMilestone?: string
): RelationshipState {
  const affinity = Math.max(-100, Math.min(100, current.affinity + deltaAffinity))
  // Calculate intimacy scaling: higher affinity opens higher potential intimacy
  const intimacyLevel = Math.max(0, Math.min(10, Math.floor((affinity + 100) / 20)))
  const trustLevel = Math.max(0, Math.min(10, Math.floor((affinity + 50) / 15)))

  const milestones = [...current.milestones]
  if (newMilestone && !milestones.includes(newMilestone)) {
    milestones.push(newMilestone)
  }

  return {
    characterId: current.characterId,
    targetId: current.targetId,
    affinity,
    intimacyLevel,
    trustLevel,
    milestones,
  }
}

/**
 * Builds tone adjustment directive for the context assembler.
 */
export function buildRelationshipPromptTone(rel: RelationshipState): string {
  if (rel.intimacyLevel >= 8) {
    return 'Relationship: Intimate, deeply trusting, open, shared history, warm affection.'
  }
  if (rel.affinity > 40) {
    return 'Relationship: Friendly, warm, relaxed, receptive.'
  }
  if (rel.affinity < -20) {
    return 'Relationship: Guarded, distant, skeptical, formal boundary.'
  }
  return 'Relationship: Acquainted, respectful, neutral-warm conversational tone.'
}

export interface LearnedTrait {
  id: string
  characterId: string
  category: 'PET_NAME' | 'HABIT' | 'PREFERENCE' | 'INSIDE_JOKE'
  value: string
  isApproved: boolean
}

/**
 * Filters and formats user-approved learned character traits (F-17).
 */
export function formatLearnedTraitsForPrompt(traits: LearnedTrait[]): string {
  const approved = traits.filter((t) => t.isApproved)
  if (approved.length === 0) return ''

  return (
    '[Character Learned Attitudes & Inside Habits]\n' +
    approved.map((t) => `- [${t.category}]: ${t.value}`).join('\n')
  )
}

/**
 * Ensemble-first scenario generator (F-07).
 * Sets up a dynamic group premise with individual objectives and turn order.
 */
export function generateEnsembleScenario(
  cast: { id: string; name: string; role: string }[],
  premise: string
): { openingDirections: string; initialTurnOrder: string[] } {
  const names = cast.map((c) => c.name).join(', ')
  const directions = `Ensemble Scene: ${premise}\nCast present: ${names}.\nEach character speaks according to their personality and knowledge scope.`
  const initialTurnOrder = cast.map((c) => c.id)

  return {
    openingDirections: directions,
    initialTurnOrder,
  }
}
