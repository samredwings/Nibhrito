export type EmbeddingTask = 'query' | 'document'

export interface EmbeddingProvider {
  readonly name: string
  embed(
    texts: readonly string[],
    options?: { task?: EmbeddingTask }
  ): Promise<number[][]>
}

export interface MemoryEmbedding {
  memoryId: string
  content: string
  embedding: number[]
}

export interface MemoryRetrievalResult<TMemory> {
  memory: TMemory
  score: number
}
