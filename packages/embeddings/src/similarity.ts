/**
 * Cosine similarity between two embedding vectors.
 * Returns 0 for empty or zero-magnitude vectors and rejects incompatible dimensions.
 */
export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length) {
    throw new RangeError(`Embedding dimensions differ (${a.length} !== ${b.length})`)
  }
  if (a.length === 0) return 0

  let dot = 0
  let magnitudeA = 0
  let magnitudeB = 0

  for (let index = 0; index < a.length; index += 1) {
    const left = a[index]
    const right = b[index]
    if (!Number.isFinite(left) || !Number.isFinite(right)) {
      throw new TypeError('Embedding vectors must contain only finite numbers')
    }
    dot += left * right
    magnitudeA += left * left
    magnitudeB += right * right
  }

  if (magnitudeA === 0 || magnitudeB === 0) return 0
  return dot / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB))
}
