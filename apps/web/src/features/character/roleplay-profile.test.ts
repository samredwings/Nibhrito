import { describe, expect, it } from 'vitest'
import { buildRoleplayInstructions, type CharacterRoleplayProfile } from './roleplay-profile'

const profile: CharacterRoleplayProfile = {
  role: 'Lead / initiator',
  customRole: 'An old custom role',
  dynamic: 'Dominant / leading',
  relationship: 'Strangers',
  traits: ['Confident', 'Witty'],
  initiative: 4,
  pacing: 'Slow-burn',
  narrationStyle: 'Dialogue-led',
  perspective: 'First-person (character voice)',
  adultContent: 'Explicit only when invited',
  consentApproach: 'Ask before escalation',
  hardLimits: 'Never ignore a stop request',
  softBoundaries: 'Check in around new dynamics',
  notes: 'Speaks with dry humour',
  stayInCharacter: true,
  proactiveHooks: true,
}

describe('buildRoleplayInstructions', () => {
  it('uses the selected preset role rather than a stale hidden custom-role value', () => {
    const instructions = buildRoleplayInstructions(profile)

    expect(instructions).toContain('Character role: Lead / initiator')
    expect(instructions).not.toContain('Character role: An old custom role')
  })

  it('uses the custom role only when the custom role option is selected', () => {
    const instructions = buildRoleplayInstructions({
      ...profile,
      role: 'Custom role',
      customRole: 'An old custom role',
    })

    expect(instructions).toContain('Character role: An old custom role')
  })

  it('keeps user agency and consent boundaries in the generated character directions', () => {
    const instructions = buildRoleplayInstructions(profile)

    expect(instructions).toContain('Hard limits (never cross): Never ignore a stop request')
    expect(instructions).toContain('Never assume consent')
    expect(instructions).toContain('Never write the user character’s dialogue')
  })
})
