import { describe, expect, it } from 'vitest'
import type { Memory } from '@nibhrito/contracts'
import type { EmbeddingProvider } from '../types'
import { cosineSimilarity, MemoryRetriever } from '../index'

const memory = (id: string, content: string): Memory => ({
  id,
  content,
  type: 'FACT',
  importance: 5,
  scope: 'GLOBAL',
  isPinned: false,
  isApproved: true,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
})

class TestProvider implements EmbeddingProvider {
  readonly name = 'test-vectors'
  async embed(texts: readonly string[]): Promise<number[][]> {
    return texts.map((text) => text.toLowerCase().includes('moon') ? [1, 0] : [0, 1])
  }
}

describe('cosineSimilarity', () => {
  it('returns normalized similarity and safely handles zero vectors', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBe(1)
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0)
    expect(cosineSimilarity([0, 0], [1, 2])).toBe(0)
  })
})

describe('MemoryRetriever', () => {
  it('embeds memory content and returns top matches by cosine score', async () => {
    const retriever = new MemoryRetriever(new TestProvider())
    const memories = [
      memory('one', 'The moon is visible tonight.'),
      memory('two', 'The river is running quickly.'),
    ]

    const results = await retriever.retrieve('moonlight', memories, 1)

    expect(results).toHaveLength(1)
    expect(results[0].memory.id).toBe('one')
    expect(results[0].score).toBe(1)
  })

  it('re-embeds changed memory content on upsert', async () => {
    const retriever = new MemoryRetriever(new TestProvider())
    const original = memory('one', 'Moon')
    await retriever.upsert(original)
    await retriever.upsert({ ...original, content: 'A river' })

    const results = await retriever.retrieve('water', [{ ...original, content: 'A river' }])
    expect(results[0].memory.content).toBe('A river')
  })
})
