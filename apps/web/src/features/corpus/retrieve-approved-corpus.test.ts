import { describe, expect, it } from 'vitest'
import { selectApprovedCorpusChunks } from './retrieve-approved-corpus'
import type { CorpusVocabularyRecord } from '@nibhrito/bengali-corpus'

function entry(id: string, approved: boolean, reviewStatus: 'approved' | 'pending'): CorpusVocabularyRecord {
  return {
    id,
    normalizedKey: 'bristi',
    term: 'বৃষ্টি',
    variants: [],
    category: 'standard',
    register: ['standard'],
    meaning: 'rain',
    aliases: ['rain'],
    banglish: ['bristi'],
    examples: ['বৃষ্টি শুরু হলো'],
    approved,
    reviewStatus,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    sourceDocumentIds: ['source-1'],
    sourceSnippets: [],
    confidence: 1,
  }
}

describe('approved corpus retrieval', () => {
  it('returns matching approved entries and excludes pending entries', () => {
    const chunks = selectApprovedCorpusChunks('rain', [
      entry('approved-entry', true, 'approved'),
      entry('pending-entry', false, 'pending'),
    ])

    expect(chunks).toHaveLength(1)
    expect(chunks[0]).toMatchObject({
      id: 'approved-entry',
      documentId: 'source-1',
      content: expect.stringContaining('rain'),
    })
  })

  it('preserves distinct source IDs when approved entries have identical excerpt text', () => {
    const chunks = selectApprovedCorpusChunks('rain', [
      entry('first-approved-entry', true, 'approved'),
      entry('second-approved-entry', true, 'approved'),
    ])

    expect(chunks.map((chunk) => chunk.id)).toEqual([
      'first-approved-entry',
      'second-approved-entry',
    ])
  })

  it('caps the number of retrieved entries and total prompt size', () => {
    const entries = Array.from({ length: 12 }, (_, index) => ({
      ...entry(`entry-${index}`, true, 'approved'),
      id: `entry-${index}`,
      meaning: 'rain ' + 'weather '.repeat(80),
    }))

    const chunks = selectApprovedCorpusChunks('rain weather', entries)
    expect(chunks.length).toBeLessThanOrEqual(8)
    expect(chunks.reduce((sum, chunk) => sum + chunk.content.length, 0)).toBeLessThanOrEqual(2400)
  })
})
