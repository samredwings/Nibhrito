import {
  JsonCorpusDatabase,
  retrieveCorpusExcerpts,
  type CorpusVocabularyRecord,
} from '@nibhrito/bengali-corpus'
import type { CorpusChunk } from '@nibhrito/contracts'
import { IndexedDbJsonStorage } from './indexeddb-storage'

const MAX_CHUNKS = 8
const MAX_TOTAL_CHARS = 2400
const MAX_CHUNK_CHARS = 500

function entryText(entry: CorpusVocabularyRecord): string {
  return [
    `${entry.term}: ${entry.meaning || ''}`,
    entry.variants.length ? `Variants: ${entry.variants.join(', ')}` : '',
    entry.banglish?.length ? `Banglish: ${entry.banglish.join(', ')}` : '',
    entry.examples?.length ? `Examples: ${entry.examples.slice(0, 3).join(' | ')}` : '',
  ].filter(Boolean).join('\n').slice(0, MAX_CHUNK_CHARS)
}

export function selectApprovedCorpusChunks(
  query: string,
  entries: CorpusVocabularyRecord[],
): CorpusChunk[] {
  const approved = entries.filter((entry) => entry.approved && entry.reviewStatus === 'approved')
  if (!query.trim() || approved.length === 0) return []

  const textById = new Map(approved.map((entry) => [entry.id, entryText(entry)]))
  const idByText = new Map([...textById.entries()].map(([id, text]) => [text, id]))
  const matches = retrieveCorpusExcerpts(
    query,
    [...textById.values()],
    MAX_CHUNKS,
    undefined,
    approved,
  )

  const chunks: CorpusChunk[] = []
  let totalChars = 0
  for (const match of matches) {
    const id = idByText.get(match.text)
    if (!id || totalChars + match.text.length > MAX_TOTAL_CHARS) continue
    const entry = approved.find((item) => item.id === id)
    if (!entry) continue
    chunks.push({
      id,
      documentId: entry.sourceDocumentIds[0] || id,
      content: match.text,
      index: chunks.length,
      metadata: { category: entry.category, register: entry.register },
    })
    totalChars += match.text.length
  }
  return chunks
}

export async function retrieveApprovedCorpusChunks(query: string): Promise<CorpusChunk[]> {
  try {
    const database = new JsonCorpusDatabase(new IndexedDbJsonStorage())
    const approved = await database.searchEntries('', { status: 'approved', approvedOnly: true })
    return selectApprovedCorpusChunks(query, approved)
  } catch {
    // A missing or unavailable local corpus must not prevent a chat reply.
    return []
  }
}
