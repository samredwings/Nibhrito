export function parseCharacterTags(value: string): string[] {
  const seen = new Set<string>()
  const tags: string[] = []

  for (const rawTag of value.split(/[\n,]+/)) {
    const tag = rawTag.trim().replace(/^#+/, '').trim()
    const key = tag.toLocaleLowerCase()
    if (!tag || seen.has(key)) continue
    seen.add(key)
    tags.push(tag)
  }

  return tags
}

export function isValidCharacterTags(tags: readonly string[]): boolean {
  return tags.length <= 12 && tags.every((tag) => {
    const length = tag.trim().length
    return length >= 1 && length <= 40
  })
}
