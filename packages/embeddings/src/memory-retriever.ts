import type { Memory } from '@nibhrito/contracts'
import type { EmbeddingProvider, MemoryEmbedding, MemoryRetrievalResult } from './types'
import { cosineSimilarity } from './similarity'

/**
 * In-process vector index for durable Memory records. It reuses embeddings while
 * content is unchanged and lazily hydrates old records fetched from Postgres.
 */
export class MemoryRetriever {
  private readonly provider: EmbeddingProvider
  private readonly vectors = new Map<string, MemoryEmbedding>()

  constructor(provider: EmbeddingProvider) {
    this.provider = provider
  }

  get providerName(): string {
    return this.provider.name
  }

  async upsert(memory: Memory): Promise<void> {
    const cached = this.vectors.get(memory.id)
    if (cached?.content === memory.content) return

    const [embedding] = await this.provider.embed([memory.content], { task: 'document' })
    if (!embedding || embedding.length === 0) {
      throw new Error(`Embedding provider ${this.provider.name} returned an empty memory vector`)
    }
    this.vectors.set(memory.id, {
      memoryId: memory.id,
      content: memory.content,
      embedding,
    })
  }

  async upsertMany(memories: readonly Memory[]): Promise<void> {
    const missing = memories.filter((memory) => this.vectors.get(memory.id)?.content !== memory.content)
    if (missing.length === 0) return

    const embeddings = await this.provider.embed(
      missing.map((memory) => memory.content),
      { task: 'document' }
    )
    if (embeddings.length !== missing.length) {
      throw new Error('Embedding provider returned an unexpected number of memory vectors')
    }

    missing.forEach((memory, index) => {
      const embedding = embeddings[index]
      if (!embedding || embedding.length === 0) {
        throw new Error(`Embedding provider ${this.provider.name} returned an empty memory vector`)
      }
      this.vectors.set(memory.id, {
        memoryId: memory.id,
        content: memory.content,
        embedding,
      })
    })
  }

  remove(memoryId: string): void {
    this.vectors.delete(memoryId)
  }

  clear(): void {
    this.vectors.clear()
  }

  async retrieve(
    query: string,
    memories: readonly Memory[],
    topK = 8
  ): Promise<Array<MemoryRetrievalResult<Memory>>> {
    const limit = Math.max(0, Math.floor(topK))
    if (limit === 0 || memories.length === 0 || !query.trim()) return []

    const eligible = memories.filter((memory) => memory.isApproved)
    if (eligible.length === 0) return []

    await this.upsertMany(eligible)
    const [queryEmbedding] = await this.provider.embed([query], { task: 'query' })
    if (!queryEmbedding || queryEmbedding.length === 0) {
      throw new Error(`Embedding provider ${this.provider.name} returned an empty query vector`)
    }

    return eligible
      .map((memory) => {
        const indexed = this.vectors.get(memory.id)
        if (!indexed) throw new Error(`Memory ${memory.id} was not indexed`)
        return { memory, score: cosineSimilarity(queryEmbedding, indexed.embedding) }
      })
      .sort((a, b) => b.score - a.score || Number(b.memory.isPinned) - Number(a.memory.isPinned))
      .slice(0, limit)
  }
}
