import { describe, expect, it } from 'vitest'
import { isValidCharacterTags, parseCharacterTags } from './character-tags'

describe('character tags', () => {
  it('parses comma, newline and hashtag separated tags without duplicates', () => {
    expect(parseCharacterTags(' slow-burn, #mystery\nFantasy, mystery ')).toEqual(['slow-burn', 'mystery', 'Fantasy'])
  })

  it('limits tag count and label length', () => {
    expect(isValidCharacterTags(Array.from({ length: 12 }, (_, index) => `tag-${index}`))).toBe(true)
    expect(isValidCharacterTags(Array.from({ length: 13 }, (_, index) => `tag-${index}`))).toBe(false)
    expect(isValidCharacterTags(['x'.repeat(41)])).toBe(false)
    expect(isValidCharacterTags(['   '])).toBe(false)
  })
})
