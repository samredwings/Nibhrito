import { describe, expect, it } from 'vitest'
import { CREATE_FROM_STORY, createInitialStoryCastChoices, resolveStoryCastChoices } from './story-mapping'

const storyCharacters = [
  { name: 'Mira', personality: 'An observant archivist', backstory: 'Raised by the river.' },
  { name: 'Rafi', personality: 'A loyal cartographer' },
]
const savedCharacters = [
  { id: 'user', name: 'Sam', isDefaultUser: true },
  { id: 'saved-mira', name: 'Mira (saved)' },
]

describe('resolveStoryCastChoices', () => {
  it('creates default character profiles from story information when no saved profile is selected', () => {
    const assignments = resolveStoryCastChoices(storyCharacters, {}, savedCharacters)

    expect(assignments).toEqual([
      { kind: 'CREATE', storyCharacter: storyCharacters[0] },
      { kind: 'CREATE', storyCharacter: storyCharacters[1] },
    ])
  })

  it('maps a story character to an existing saved character without changing the story name', () => {
    const assignments = resolveStoryCastChoices(storyCharacters, { 0: 'saved-mira' }, savedCharacters)

    expect(assignments[0]).toMatchObject({ kind: 'SAVED', storyCharacter: { name: 'Mira' }, savedCharacter: { id: 'saved-mira' } })
    expect(assignments[1]?.kind).toBe('CREATE')
  })

  it('maps the default user to a user-controlled story role and auto-creates the other characters', () => {
    const assignments = resolveStoryCastChoices(storyCharacters, { 0: 'user' }, savedCharacters)

    expect(assignments[0]).toMatchObject({ kind: 'USER', storyCharacter: { name: 'Mira' }, savedCharacter: { id: 'user' } })
    expect(assignments[1]?.kind).toBe('CREATE')
  })



  it('preselects only requested saved profiles whose names exactly match story roles', () => {
    const choices = createInitialStoryCastChoices(
      [{ name: 'Mira' }, { name: 'Rafi' }, { name: 'New character' }],
      [
        { id: 'user', name: 'Mira', isDefaultUser: true },
        { id: 'saved-mira', name: 'mira' },
        { id: 'saved-rafi', name: 'Rafi' },
        { id: 'not-selected', name: 'New character' },
      ],
      ['saved-mira', 'saved-rafi'],
    )

    expect(choices).toEqual({ 0: 'saved-mira', 1: 'saved-rafi' })
  })

  it('rejects assigning one saved character to multiple story roles', () => {
    expect(() => resolveStoryCastChoices(storyCharacters, { 0: 'saved-mira', 1: 'saved-mira' }, savedCharacters))
      .toThrow(/only be assigned to one/i)
  })

  it('allows a single story protagonist to be assigned to the default user', () => {
    expect(resolveStoryCastChoices([{ name: 'Mira' }], { 0: 'user' }, savedCharacters))
      .toMatchObject([{ kind: 'USER', storyCharacter: { name: 'Mira' } }])
  })

  it('rejects duplicate user mappings and unavailable saved-character selections', () => {
    expect(() => resolveStoryCastChoices(storyCharacters, { 0: 'user', 1: 'user' }, savedCharacters))
      .toThrow(/only one story character/i)
    expect(() => resolveStoryCastChoices(storyCharacters, { 0: 'deleted-character' }, savedCharacters))
      .toThrow(/no longer available/i)
    expect(CREATE_FROM_STORY).toBe('__create_from_story__')
  })
})
