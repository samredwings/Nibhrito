import { describe, expect, it } from 'vitest'
import {
  createRandomGymCharacterSeed,
  GYM_CHARACTER_DATASET_SOURCE,
} from './gym-character-dataset'

describe('gym character starter dataset', () => {
  it('records the Hugging Face Space and inspected source revision', () => {
    expect(GYM_CHARACTER_DATASET_SOURCE.url).toBe('https://huggingface.co/spaces/mitdow/deepsite-project-g7pus')
    expect(GYM_CHARACTER_DATASET_SOURCE.revision).toMatch(/^[a-f0-9]{40}$/)
  })

  it('creates a complete starter profile using the first values when randomness is zero', () => {
    const seed = createRandomGymCharacterSeed(() => 0)

    expect(seed).toMatchObject({
      name: 'Alex',
      title: 'The supportive coach',
      occupation: 'Personal trainer',
      role: 'Mentor / guide',
      relationship: 'Open-ended',
      initiative: 4,
      tags: ['gym', 'fitness', 'contemporary'],
    })
    expect(seed.appearance).toContain('Athletic build')
    expect(seed.personality).toContain('supportive personal trainer')
    expect(seed.scenario).toContain('late evening')
    expect(seed.greeting).toContain('deadlift')
  })

  it('can select the final option in each collection without producing an age or adult-confirmation value', () => {
    const seed = createRandomGymCharacterSeed(() => 0.999999)

    expect(seed).toMatchObject({
      name: 'Rowan',
      title: 'The mindful yoga teacher',
      occupation: 'Yoga instructor',
      role: 'Mentor / guide',
      relationship: 'Open-ended',
      initiative: 3,
    })
    expect(seed.appearance).toContain('volleyball-athlete')
    expect(seed.personality).toContain('yoga instructor')
    expect(seed.scenario).toContain('rooftop')
    expect(seed.greeting).toContain('form check')
    expect(seed).not.toHaveProperty('age')
    expect(seed).not.toHaveProperty('adultConfirmation')
  })
})
