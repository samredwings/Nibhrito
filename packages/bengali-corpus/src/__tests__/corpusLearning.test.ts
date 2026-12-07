import { describe, expect, it } from 'vitest';
import { JsonCorpusDatabase, type JsonStorageAdapter } from '../corpusDatabase';
import { parseCsv } from '../documentImport';
import { extractVocabularyCandidates } from '../learning';
import { normalizeSearchText, retrieveCorpusExcerpts } from '../index';

class MemoryStorage implements JsonStorageAdapter {
  private value: string | null = null;
  async read(): Promise<string | null> { return this.value; }
  async write(_key: string, contents: string): Promise<void> { this.value = contents; }
}

describe('Bengali corpus database', () => {
  it('keeps new candidates pending until approval', async () => {
    const db = new JsonCorpusDatabase(new MemoryStorage());
    const documentId = await db.addDocument({
      name: 'vocabulary.csv', mimeType: 'text/csv', extractedCharacters: 20, status: 'processed'
    });
    const result = await db.addCandidates([{
      term: 'ঢাকাইয়া শব্দ', category: 'regional', register: ['dhakaiya', 'mixed'],
      sourceDocumentId: documentId, confidence: 0.8
    }]);
    expect(result.added).toBe(1);
    const pending = await db.searchEntries('', { status: 'pending' });
    expect(pending).toHaveLength(1);
    expect(await db.getApprovedVocabulary()).toHaveLength(0);
    await db.approveEntry(pending[0].id);
    expect(await db.getApprovedVocabulary()).toHaveLength(1);
  });

  it('merges duplicate normalized terms', async () => {
    const db = new JsonCorpusDatabase(new MemoryStorage());
    const documentId = await db.addDocument({
      name: 'terms.csv', mimeType: 'text/csv', extractedCharacters: 10, status: 'processed'
    });
    await db.addCandidates([{ term: 'ভালোবাসা', sourceDocumentId: documentId }]);
    const result = await db.addCandidates([{
      term: 'ভালোবাসা', variants: ['ভালবাসা'], sourceDocumentId: documentId
    }]);
    expect(result.added).toBe(0);
    expect(result.merged).toBe(1);
    expect(await db.searchEntries('ভালবাসা')).toHaveLength(1);
  });

  it('exports and imports a JSON backup', async () => {
    const first = new JsonCorpusDatabase(new MemoryStorage());
    const documentId = await first.addDocument({
      name: 'terms.csv', mimeType: 'text/csv', extractedCharacters: 10, status: 'processed'
    });
    await first.addCandidates([{ term: 'চুম্বন', category: 'romantic', sourceDocumentId: documentId }]);
    const second = new JsonCorpusDatabase(new MemoryStorage());
    const imported = await second.importJsonBackup(await first.exportJson());
    expect(imported.added).toBe(1);
    expect(await second.searchEntries('চুম্বন')).toHaveLength(1);
  });
});

describe('document parsing and learning', () => {
  it('parses quoted CSV cells', () => {
    expect(parseCsv('term,meaning\n"শব্দ","অর্থ, ব্যাখ্যা"')).toEqual([
      ['term', 'meaning'], ['শব্দ', 'অর্থ, ব্যাখ্যা']
    ]);
  });

  it('reads term and category columns from a vocabulary sheet', () => {
    const candidates = extractVocabularyCandidates({
      text: 'ঢাকাইয়া শব্দ | আঞ্চলিক প্রকাশ',
      rows: [['term', 'meaning', 'category'], ['ঢাকাইয়া শব্দ', 'আঞ্চলিক প্রকাশ', 'regional']],
      sourceDocumentId: 'doc_test', vocabulary: []
    });
    expect(candidates[0].term).toBe('ঢাকাইয়া শব্দ');
    expect(candidates[0].category).toBe('regional');
  });

  it('does not infer broken Bengali fragments from a one-line CSV import', () => {
    const candidates = extractVocabularyCandidates({
      text: 'ঢাকাইয়া শব্দ | একটি আঞ্চলিক প্রকাশ | regional',
      rows: [
        ['term', 'meaning', 'category'],
        ['ঢাকাইয়া শব্দ', 'একটি আঞ্চলিক প্রকাশ', 'regional']
      ],
      sourceDocumentId: 'doc_single_line',
      vocabulary: []
    });
    expect(candidates.map(candidate => candidate.term)).toEqual(['ঢাকাইয়া শব্দ']);
  });


  it('preserves Bengali vowel signs and does not match inflected suffixes as exact words', () => {
    expect(normalizeSearchText('কথায়')).toBe('কথায়');
    expect(retrieveCorpusExcerpts('কথা', ['কথায় বলল'], 3, 'mixed')).toHaveLength(0);
    expect(retrieveCorpusExcerpts('কথা', ['কথা বলল'], 3, 'mixed')).toHaveLength(1);
  });

});
