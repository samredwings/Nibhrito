import type { EmbeddingProvider, EmbeddingTask } from '../types'

interface OpenAIEmbeddingResponse {
  data?: Array<{ index?: number; embedding?: number[] }>
  error?: { message?: string }
}

export interface OpenAIEmbeddingProviderOptions {
  apiKey: string
  model?: string
  baseUrl?: string
  dimensions?: number
  fetcher?: typeof fetch
}

export class OpenAIEmbeddingProvider implements EmbeddingProvider {
  readonly name: string
  private readonly options: OpenAIEmbeddingProviderOptions

  constructor(options: OpenAIEmbeddingProviderOptions) {
    if (!options.apiKey.trim()) throw new Error('OpenAI embeddings require an API key')
    this.options = options
    this.name = `openai:${options.model ?? 'text-embedding-3-small'}`
  }

  async embed(texts: readonly string[], _options: { task?: EmbeddingTask } = {}): Promise<number[][]> {
    if (texts.length === 0) return []
    const fetcher = this.options.fetcher ?? fetch
    const response = await fetcher(
      `${(this.options.baseUrl ?? 'https://api.openai.com/v1').replace(/\/$/, '')}/embeddings`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.options.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.options.model ?? 'text-embedding-3-small',
          input: [...texts],
          ...(this.options.dimensions ? { dimensions: this.options.dimensions } : {}),
        }),
      }
    )

    const payload = await response.json() as OpenAIEmbeddingResponse
    if (!response.ok) {
      throw new Error(payload.error?.message ?? `OpenAI embedding request failed (${response.status})`)
    }
    if (!Array.isArray(payload.data) || payload.data.length !== texts.length) {
      throw new Error('OpenAI returned an unexpected number of embedding vectors')
    }

    return [...payload.data]
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .map((item) => {
        if (!Array.isArray(item.embedding) || item.embedding.some((value) => !Number.isFinite(value))) {
          throw new Error('OpenAI returned an invalid embedding vector')
        }
        return item.embedding
      })
  }
}
