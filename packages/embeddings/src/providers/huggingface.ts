import type { EmbeddingProvider, EmbeddingTask } from '../types'

export interface HuggingFaceEmbeddingProviderOptions {
  model: string
  apiToken?: string
  endpointUrl?: string
  fetcher?: typeof fetch
}

export class HuggingFaceEmbeddingProvider implements EmbeddingProvider {
  readonly name: string
  private readonly options: HuggingFaceEmbeddingProviderOptions

  constructor(options: HuggingFaceEmbeddingProviderOptions) {
    if (!options.model.trim()) throw new Error('Hugging Face embeddings require a model name')
    this.options = options
    this.name = `huggingface:${options.model}`
  }

  async embed(texts: readonly string[], _options: { task?: EmbeddingTask } = {}): Promise<number[][]> {
    if (texts.length === 0) return []
    const endpoint = this.options.endpointUrl ??
      `https://router.huggingface.co/hf-inference/models/${encodeURIComponent(this.options.model)}`
    const response = await (this.options.fetcher ?? fetch)(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(this.options.apiToken ? { Authorization: `Bearer ${this.options.apiToken}` } : {}),
      },
      body: JSON.stringify({ inputs: [...texts], options: { wait_for_model: true } }),
    })

    const payload = await response.json() as unknown
    if (!response.ok) {
      const detail = payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `HTTP ${response.status}`
      throw new Error(`Hugging Face embedding request failed: ${detail}`)
    }

    const vectors = extractVectors(payload)
    if (vectors.length !== texts.length) {
      throw new Error('Hugging Face returned an unexpected number of embedding vectors')
    }
    return vectors
  }
}

function extractVectors(payload: unknown): number[][] {
  const candidate = payload && typeof payload === 'object' && 'embeddings' in payload
    ? (payload as { embeddings: unknown }).embeddings
    : payload

  if (!Array.isArray(candidate)) throw new Error('Hugging Face returned an invalid embedding payload')
  if (candidate.length > 0 && typeof candidate[0] === 'number') {
    const vector = candidate as number[]
    if (vector.some((value) => !Number.isFinite(value))) throw new Error('Hugging Face returned non-finite values')
    return [vector]
  }

  // Feature-extraction endpoints can return a token matrix per text. Mean-pool it
  // here so providers return the same one-vector-per-document contract.
  return candidate.map((item) => {
    if (!Array.isArray(item)) throw new Error('Hugging Face returned an invalid vector')
    if (item.length > 0 && Array.isArray(item[0])) {
      const rows = item as number[][]
      const dimensions = rows[0]?.length ?? 0
      const pooled = new Array<number>(dimensions).fill(0)
      for (const row of rows) {
        if (row.length !== dimensions) throw new Error('Hugging Face returned inconsistent token vector sizes')
        row.forEach((value, index) => { pooled[index] += value })
      }
      return pooled.map((value) => value / rows.length)
    }
    const vector = item as number[]
    if (vector.some((value) => !Number.isFinite(value))) throw new Error('Hugging Face returned non-finite values')
    return vector
  })
}
