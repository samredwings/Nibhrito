import type { EmbeddingProvider, EmbeddingTask } from '../types'

type PipelineResult = {
  tolist?: () => unknown
  data?: Float32Array | number[]
  dims?: number[]
} | Float32Array | number[] | number[][]

type FeatureExtractionPipeline = (
  texts: string | string[],
  options?: { pooling?: 'mean' | 'cls' | 'last_token'; normalize?: boolean }
) => Promise<PipelineResult>

type PipelineFactory = (
  task: 'feature-extraction',
  model: string,
  options?: { device?: 'wasm' | 'webgpu' }
) => Promise<FeatureExtractionPipeline>

export const TRANSFORMERS_MODELS = {
  multilingualMiniLM: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
  miniLM: 'Xenova/all-MiniLM-L6-v2',
  bgeSmallEnglish: 'Xenova/bge-small-en-v1.5',
  bgeM3: 'Xenova/bge-m3',
} as const

export interface TransformersJsEmbeddingProviderOptions {
  model?: string
  device?: 'wasm' | 'webgpu'
  pipelineFactory?: PipelineFactory
}

/**
 * Local feature-extraction provider for @huggingface/transformers (Transformers.js).
 * The optional peer package is loaded lazily, so server deployments that use remote
 * embeddings do not have to ship large model runtimes or weights.
 */
export class TransformersJsEmbeddingProvider implements EmbeddingProvider {
  readonly name: string
  private readonly options: TransformersJsEmbeddingProviderOptions
  private pipelinePromise?: Promise<FeatureExtractionPipeline>

  constructor(options: TransformersJsEmbeddingProviderOptions = {}) {
    this.options = options
    this.name = `transformers.js:${options.model ?? TRANSFORMERS_MODELS.multilingualMiniLM}`
  }

  async embed(texts: readonly string[], _options: { task?: EmbeddingTask } = {}): Promise<number[][]> {
    if (texts.length === 0) return []
    const pipeline = await this.getPipeline()
    const result = await pipeline([...texts], { pooling: 'mean', normalize: true })
    return normalizePipelineResult(result, texts.length)
  }

  private getPipeline(): Promise<FeatureExtractionPipeline> {
    if (!this.pipelinePromise) {
      this.pipelinePromise = (async () => {
        if (this.options.pipelineFactory) {
          return this.options.pipelineFactory(
            'feature-extraction',
            this.options.model ?? TRANSFORMERS_MODELS.multilingualMiniLM,
            { device: this.options.device ?? 'wasm' }
          )
        }

        // Keep this as a runtime-resolved optional dependency so remote-only deployments
        // do not need the native ONNX runtime package in their installation graph.
        const moduleName = '@huggingface/transformers'
        const transformers = await import(moduleName) as { pipeline: PipelineFactory }
        return transformers.pipeline(
          'feature-extraction',
          this.options.model ?? TRANSFORMERS_MODELS.multilingualMiniLM,
          { device: this.options.device ?? 'wasm' }
        )
      })()
    }
    return this.pipelinePromise
  }
}

function normalizePipelineResult(result: PipelineResult, expected: number): number[][] {
  const raw = result && typeof result === 'object' && 'tolist' in result && typeof result.tolist === 'function'
    ? result.tolist()
    : result && typeof result === 'object' && 'data' in result && result.data
      ? result.data
      : result

  if (!Array.isArray(raw) && !(raw instanceof Float32Array)) {
    throw new Error('Transformers.js returned an unsupported feature-extraction result')
  }

  if (raw instanceof Float32Array || (Array.isArray(raw) && typeof raw[0] === 'number')) {
    if (expected !== 1) throw new Error('Transformers.js returned one vector for multiple inputs')
    return [Array.from(raw as ArrayLike<number>)]
  }

  const vectors = raw as Array<number[] | number[][]>
  if (vectors.length !== expected) throw new Error('Transformers.js returned an unexpected number of vectors')

  return vectors.map((item) => {
    if (!Array.isArray(item)) throw new Error('Transformers.js returned an invalid vector')
    if (item.length > 0 && Array.isArray(item[0])) {
      const rows = item as number[][]
      const dimensions = rows[0]?.length ?? 0
      const pooled = new Array<number>(dimensions).fill(0)
      for (const row of rows) row.forEach((value, index) => { pooled[index] += value })
      return pooled.map((value) => value / rows.length)
    }
    return item as number[]
  })
}
