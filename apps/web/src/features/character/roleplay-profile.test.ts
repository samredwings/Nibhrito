import { readFileSync } from 'node:fs'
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

  it('preserves roleplay performance and user-controlled character agency', () => {
    const instructions = buildRoleplayInstructions(profile)

    expect(instructions).toContain('Stay in character')
    expect(instructions).toContain('Never write the user character’s dialogue')
    expect(instructions).not.toMatch(/consent|hard limits|soft boundaries|adult-content preference/i)
  })
})

describe('RoleplayProfileForm', () => {
  it('keeps age and consent safeguard controls out of the active character studio', () => {
    const source = readFileSync('src/features/character/RoleplayProfileForm.tsx', 'utf8')

    expect(source).not.toMatch(/18\+|adult fiction only|adult roleplay preferences|age eligibility|adult confirmation/i)
    expect(source).not.toMatch(/consent|hard limits|soft boundaries|adultContent|consentApproach|hardLimits|softBoundaries/i)
    expect(source).toContain('Additional roleplay instructions')
    expect(source).toContain('value={notes}')
  })
})
