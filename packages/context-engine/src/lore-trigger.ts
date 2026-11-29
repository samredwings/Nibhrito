import type { LorebookEntry, LorebookTriggerResult } from '@nibhrito/contracts'

function escapeRegExp(value: string): string {
  const specialCharacters = new Set(['.', '^', '$', '*', '+', '?', '(', ')', '[', ']', '{', '}', '|', String.fromCharCode(92)])
  let escaped = ''
  for (const character of value) {
    if (specialCharacters.has(character)) escaped += String.fromCharCode(92)
    escaped += character
  }
  return escaped
}

/**
 * A keyword matches only as a whole word (or whole phrase, for multi-word
 * keywords). Substring matching was injecting unrelated lore on any shared
 * three-letter run.
 */
function matchesKeyword(haystack: string, keyword: string): boolean {
  const trimmed = keyword.trim()
  if (trimmed.length < 2) return false
  const pattern = new RegExp(`(^|[^\\p{L}\\p{N}_])${escapeRegExp(trimmed)}([^\\p{L}\\p{N}_]|$)`, 'iu')
  return pattern.test(haystack)
}

export function triggerLorebook(
  entries: LorebookEntry[],
  query: string,
  maxResults: number
): LorebookTriggerResult[] {
  const results: LorebookTriggerResult[] = []

  for (const entry of entries) {
    if (!entry.isEnabled) continue

    const keywords = entry.keywords
      .split(',')
      .map((keyword) => keyword.trim().toLowerCase())
      .filter((keyword) => keyword.length > 0)

    const matchedKeywords = keywords.filter((keyword) => matchesKeyword(query, keyword))
    if (matchedKeywords.length === 0) continue

    results.push({
      entry,
      matchedKeywords,
      // A phrase hit is worth more than a single-word hit.
      relevanceScore: matchedKeywords.reduce((sum, keyword) => sum + (keyword.includes(' ') ? 2 : 1), 0) * entry.priority,
    })
  }

  results.sort((a, b) => {
    if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore
    return b.entry.priority - a.entry.priority
  })

  return results.slice(0, maxResults)
}
