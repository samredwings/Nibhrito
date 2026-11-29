import {
  HashEmbeddingProvider,
  HuggingFaceEmbeddingProvider,
  MemoryRetriever,
  OpenAIEmbeddingProvider,
  TransformersJsEmbeddingProvider,
} from '@nibhrito/embeddings'
import type { EmbeddingProvider } from '@nibhrito/embeddings'

function createProvider(): EmbeddingProvider {
  const provider = process.env.NIBHRITO_EMBEDDING_PROVIDER?.trim().toLowerCase()

  if (provider === 'openai') {
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) throw new Error('NIBHRITO_EMBEDDING_PROVIDER=openai requires OPENAI_API_KEY')
    return new OpenAIEmbeddingProvider({
      apiKey,
      model: process.env.NIBHRITO_EMBEDDING_MODEL || 'text-embedding-3-small',
      baseUrl: process.env.NIBHRITO_OPENAI_BASE_URL,
    })
  }

  if (provider === 'huggingface') {
    return new HuggingFaceEmbeddingProvider({
      model: process.env.NIBHRITO_EMBEDDING_MODEL || 'sentence-transformers/all-MiniLM-L6-v2',
      apiToken: process.env.HUGGINGFACE_API_TOKEN || process.env.HF_TOKEN,
      endpointUrl: process.env.NIBHRITO_HUGGINGFACE_EMBEDDING_URL,
    })
  }

  if (provider === 'transformers') {
    return new TransformersJsEmbeddingProvider({
      model: process.env.NIBHRITO_EMBEDDING_MODEL,
      device: process.env.NIBHRITO_EMBEDDING_DEVICE === 'webgpu' ? 'webgpu' : 'wasm',
    })
  }

  // Works without API credentials or downloading a model. Configure one of the
  // semantic providers above for higher-quality multilingual retrieval.
  return new HashEmbeddingProvider()
}

export const memoryRetriever = new MemoryRetriever(createProvider())
