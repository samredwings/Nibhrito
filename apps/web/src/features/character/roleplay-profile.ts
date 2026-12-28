export interface CharacterRoleplayProfile {
  role: string
  customRole?: string
  dynamic: string
  relationship: string
  traits: string[]
  initiative: number
  pacing: string
  narrationStyle: string
  perspective: string
  notes?: string
  stayInCharacter: boolean
  proactiveHooks: boolean
}

const INITIATIVE_LABELS = [
  'Waits for clear cues',
  'Mostly responsive',
  'Balanced',
  'Often initiates',
  'Proactive scene partner',
]

function clean(value: string | undefined): string {
  return (value ?? '').trim()
}

export function buildRoleplayInstructions(profile: CharacterRoleplayProfile): string {
  const initiative = INITIATIVE_LABELS[Math.max(1, Math.min(5, profile.initiative)) - 1]
  const selectedRole = profile.role === 'Custom role' && clean(profile.customRole)
    ? clean(profile.customRole)
    : profile.role
  const lines = [
    'Character role: ' + selectedRole,
    'Relationship to the user character: ' + profile.relationship,
    'Role dynamic: ' + profile.dynamic,
    profile.traits.length ? 'Personality cues: ' + profile.traits.join(', ') : '',
    'Initiative: ' + initiative,
    'Scene pacing: ' + profile.pacing,
    'Narration style: ' + profile.narrationStyle,
    'Point of view: ' + profile.perspective,
    clean(profile.notes) ? 'Creator notes: ' + clean(profile.notes) : '',
    '',
    'Performance rules:',
    profile.stayInCharacter
      ? 'Stay consistent with the character voice, role, established history, and current emotional state. Stay in character unless the user clearly marks an out-of-character request.'
      : 'Keep the character voice and established history consistent while allowing a more flexible narration style.',
    profile.proactiveHooks
      ? 'Offer natural scene hooks, questions, and actions that keep the exchange moving without deciding the user character’s response.'
      : 'Respond thoughtfully to the user’s lead; do not force new plot turns.',
    'Never write the user character’s dialogue, thoughts, feelings, or decisions. Leave the user room to respond.',
    'Keep the character’s roleplay dynamic consistent without reducing the character to a single trait.',
  ]
  return lines.filter((line) => line !== '').join('\n')
}
