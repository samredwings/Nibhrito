import type { EmbeddingProvider } from '../types'

/**
 * Dependency-free lexical fallback for offline development. It is not a semantic
 * language model; configure a Transformers.js or remote provider for semantic recall.
 */
export class HashEmbeddingProvider implements EmbeddingProvider {
  readonly name = 'local-hash'
  private readonly dimensions: number

  constructor(dimensions = 384) {
    if (!Number.isInteger(dimensions) || dimensions < 16) {
      throw new RangeError('Embedding dimensions must be an integer of at least 16')
    }
    this.dimensions = dimensions
  }

  async embed(texts: readonly string[]): Promise<number[][]> {
    return texts.map((text) => {
      const vector = new Array<number>(this.dimensions).fill(0)
      const terms = text.normalize('NFKC').toLocaleLowerCase().match(/[\p{L}\p{N}_]+/gu) ?? []

      for (const term of terms) {
        // FNV-1a gives deterministic feature slots without retaining raw text.
        let hash = 0x811c9dc5
        for (let index = 0; index < term.length; index += 1) {
          hash ^= term.charCodeAt(index)
          hash = Math.imul(hash, 0x01000193)
        }
        const slot = (hash >>> 0) % this.dimensions
        vector[slot] += 1
      }

      const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0))
      return magnitude === 0 ? vector : vector.map((value) => value / magnitude)
    })
  }
}
