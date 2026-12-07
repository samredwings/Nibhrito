import type { BengaliVocabularyEntry, BengaliWritingRegister, VocabularyCategory } from './index';

export type ReviewStatus = 'pending' | 'approved' | 'rejected';
export type DocumentStatus = 'processed' | 'partial' | 'failed';

export interface CorpusDocumentRecord {
  id: string;
  name: string;
  mimeType: string;
  importedAt: string;
  extractedCharacters: number;
  status: DocumentStatus;
  note?: string;
}
export interface ProposedVocabularyCandidate {
  term: string;
  variants?: string[];
  banglish?: string[];
  aliases?: string[];
  category?: VocabularyCategory;
  register?: BengaliWritingRegister[];
  meaning?: string;
  examples?: string[];
  sourceDocumentId: string;
  sourceSnippet?: string;
  confidence?: number;
}
export interface CorpusVocabularyRecord extends BengaliVocabularyEntry {
  id: string;
  normalizedKey: string;
  approved: boolean;
  reviewStatus: ReviewStatus;
  createdAt: string;
  updatedAt: string;
  sourceDocumentIds: string[];
  sourceSnippets: string[];
  confidence: number;
}
export interface CorpusDatabaseState {
  schemaVersion: 1;
  updatedAt: string;
  documents: CorpusDocumentRecord[];
  entries: CorpusVocabularyRecord[];
}
export interface JsonStorageAdapter {
  read(key: string): Promise<string | null>;
  write(key: string, contents: string): Promise<void>;
}
export interface AddCandidatesResult { added: number; merged: number; skipped: number; }

const DEFAULT_STORAGE_KEY = 'bengali-language-database.json';

function normalizeTerm(value: string): string {
  return (value || '').normalize('NFC')
    .replace(/[\u200B\u200E\u200F\uFEFF]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ').trim();
}
function clean(value: string): string {
  return (value || '').normalize('NFC').replace(/[\u200B\u200E\u200F\uFEFF]/g, '').trim();
}
function uniqueStrings(values: Array<string | undefined>): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const value = clean(raw || '');
    const key = normalizeTerm(value);
    if (value && key && !seen.has(key)) { seen.add(key); result.push(value); }
  }
  return result;
}
function makeId(prefix: string): string {
  return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 9);
}
function emptyState(): CorpusDatabaseState {
  return { schemaVersion: 1, updatedAt: new Date().toISOString(), documents: [], entries: [] };
}

/**
 * JSON database. The Android host supplies a storage adapter backed by its
 * app-private Documents directory. No React Native dependency is required here.
 */
export class JsonCorpusDatabase {
  private state: CorpusDatabaseState | null = null;
  private loading: Promise<void> | null = null;

  constructor(
    private readonly storage: JsonStorageAdapter,
    private readonly storageKey = DEFAULT_STORAGE_KEY
  ) {}

  private async ensureLoaded(): Promise<void> {
    if (this.state) return;
    if (!this.loading) {
      this.loading = (async () => {
        const raw = await this.storage.read(this.storageKey);
        if (!raw) { this.state = emptyState(); await this.persist(); return; }
        let parsed: Partial<CorpusDatabaseState>;
        try { parsed = JSON.parse(raw) as Partial<CorpusDatabaseState>; }
        catch { throw new Error('Saved Bengali corpus JSON is invalid. Restore a backup before replacing it.'); }

        this.state = {
          schemaVersion: 1,
          updatedAt: parsed.updatedAt || new Date().toISOString(),
          documents: Array.isArray(parsed.documents) ? parsed.documents : [],
          entries: Array.isArray(parsed.entries) ? parsed.entries.map(entry => {
            const term = clean(entry.term || '');
            return {
              ...entry,
              id: entry.id || makeId('term'),
              term,
              normalizedKey: entry.normalizedKey || normalizeTerm(term),
              variants: Array.isArray(entry.variants) ? entry.variants : [],
              banglish: Array.isArray(entry.banglish) ? entry.banglish : [],
              aliases: Array.isArray(entry.aliases) ? entry.aliases : [],
              examples: Array.isArray(entry.examples) ? entry.examples : [],
              register: Array.isArray(entry.register) ? entry.register : ['mixed'],
              sourceDocumentIds: Array.isArray(entry.sourceDocumentIds) ? entry.sourceDocumentIds : [],
              sourceSnippets: Array.isArray(entry.sourceSnippets) ? entry.sourceSnippets : [],
              approved: Boolean(entry.approved),
              reviewStatus: entry.reviewStatus || (entry.approved ? 'approved' : 'pending'),
              confidence: typeof entry.confidence === 'number' ? entry.confidence : 0.5,
              createdAt: entry.createdAt || new Date().toISOString(),
              updatedAt: entry.updatedAt || new Date().toISOString()
            } as CorpusVocabularyRecord;
          }) : []
        };
      })();
    }
    try { await this.loading; } finally { this.loading = null; }
  }

  private async persist(): Promise<void> {
    if (!this.state) return;
    this.state.updatedAt = new Date().toISOString();
    await this.storage.write(this.storageKey, JSON.stringify(this.state, null, 2));
  }
  async load(): Promise<CorpusDatabaseState> { await this.ensureLoaded(); return this.snapshot(); }
  snapshot(): CorpusDatabaseState {
    if (!this.state) return emptyState();
    return JSON.parse(JSON.stringify(this.state)) as CorpusDatabaseState;
  }

  async addDocument(input: Omit<CorpusDocumentRecord, 'id' | 'importedAt'>): Promise<string> {
    await this.ensureLoaded();
    const id = makeId('doc');
    this.state!.documents.unshift({ ...input, id, name: clean(input.name), importedAt: new Date().toISOString() });
    await this.persist();
    return id;
  }

  async addCandidates(candidates: ProposedVocabularyCandidate[]): Promise<AddCandidatesResult> {
    await this.ensureLoaded();
    let added = 0, merged = 0, skipped = 0;
    for (const candidate of candidates) {
      const term = clean(candidate.term || '');
      const key = normalizeTerm(term);
      if (!key || key.length < 2) { skipped++; continue; }
      const existing = this.state!.entries.find(entry => entry.normalizedKey === key);

      if (existing) {
        existing.variants = uniqueStrings([...(existing.variants || []), ...(candidate.variants || [])]);
        existing.banglish = uniqueStrings([...(existing.banglish || []), ...(candidate.banglish || [])]);
        existing.aliases = uniqueStrings([...(existing.aliases || []), ...(candidate.aliases || [])]);
        existing.examples = uniqueStrings([...(existing.examples || []), ...(candidate.examples || [])]).slice(0, 30);
        existing.sourceDocumentIds = [...new Set([...existing.sourceDocumentIds, candidate.sourceDocumentId].filter(Boolean))];
        if (candidate.sourceSnippet) {
          existing.sourceSnippets = uniqueStrings([...existing.sourceSnippets, candidate.sourceSnippet.slice(0, 700)]).slice(0, 30);
        }
        if (!existing.meaning && candidate.meaning) existing.meaning = clean(candidate.meaning);
        if (candidate.confidence !== undefined) existing.confidence = Math.max(existing.confidence, Math.min(1, candidate.confidence));
        existing.updatedAt = new Date().toISOString();
        merged++;
        continue;
      }

      const source = this.state!.documents.find(doc => doc.id === candidate.sourceDocumentId);
      this.state!.entries.unshift({
        id: makeId('term'), normalizedKey: key, term,
        variants: uniqueStrings(candidate.variants || []),
        banglish: uniqueStrings(candidate.banglish || []),
        aliases: uniqueStrings(candidate.aliases || []),
        category: candidate.category || 'other',
        register: candidate.register || ['mixed'],
        meaning: clean(candidate.meaning || ''),
        examples: uniqueStrings(candidate.examples || []).slice(0, 30),
        source: source?.name || '',
        sourceDocumentIds: candidate.sourceDocumentId ? [candidate.sourceDocumentId] : [],
        sourceSnippets: candidate.sourceSnippet ? [candidate.sourceSnippet.slice(0, 700)] : [],
        confidence: Math.max(0, Math.min(1, candidate.confidence ?? 0.4)),
        approved: false, reviewStatus: 'pending',
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      });
      added++;
    }
    await this.persist();
    return { added, merged, skipped };
  }

  async updateEntry(
    id: string,
    patch: Partial<Pick<CorpusVocabularyRecord,
      'term' | 'variants' | 'banglish' | 'aliases' | 'category' |
      'register' | 'meaning' | 'examples' | 'confidence'>>
  ): Promise<void> {
    await this.ensureLoaded();
    const entry = this.state!.entries.find(item => item.id === id);
    if (!entry) throw new Error('Vocabulary entry not found.');
    if (patch.term !== undefined) {
      const term = clean(patch.term), key = normalizeTerm(term);
      if (!key) throw new Error('Vocabulary term cannot be empty.');
      if (this.state!.entries.some(item => item.id !== id && item.normalizedKey === key)) {
        throw new Error('Another entry already uses this normalized term.');
      }
      entry.term = term; entry.normalizedKey = key;
    }
    if (patch.variants !== undefined) entry.variants = uniqueStrings(patch.variants);
    if (patch.banglish !== undefined) entry.banglish = uniqueStrings(patch.banglish);
    if (patch.aliases !== undefined) entry.aliases = uniqueStrings(patch.aliases);
    if (patch.category !== undefined) entry.category = patch.category;
    if (patch.register !== undefined) entry.register = [...new Set(patch.register)];
    if (patch.meaning !== undefined) entry.meaning = clean(patch.meaning);
    if (patch.examples !== undefined) entry.examples = uniqueStrings(patch.examples);
    if (patch.confidence !== undefined) entry.confidence = Math.max(0, Math.min(1, patch.confidence));
    entry.updatedAt = new Date().toISOString();
    await this.persist();
  }

  async setReviewStatus(id: string, status: ReviewStatus): Promise<void> {
    await this.ensureLoaded();
    const entry = this.state!.entries.find(item => item.id === id);
    if (!entry) throw new Error('Vocabulary entry not found.');
    entry.reviewStatus = status; entry.approved = status === 'approved';
    entry.updatedAt = new Date().toISOString();
    await this.persist();
  }
  async approveEntry(id: string): Promise<void> { return this.setReviewStatus(id, 'approved'); }
  async rejectEntry(id: string): Promise<void> { return this.setReviewStatus(id, 'rejected'); }

  async deleteEntry(id: string): Promise<void> {
    await this.ensureLoaded();
    this.state!.entries = this.state!.entries.filter(entry => entry.id !== id);
    await this.persist();
  }

  async searchEntries(query = '', options: {
    status?: ReviewStatus | 'all';
    category?: VocabularyCategory | 'all';
    approvedOnly?: boolean;
  } = {}): Promise<CorpusVocabularyRecord[]> {
    await this.ensureLoaded();
    const q = normalizeTerm(query);
    return this.state!.entries.filter(entry => {
      if (options.approvedOnly && !entry.approved) return false;
      if (options.status && options.status !== 'all' && entry.reviewStatus !== options.status) return false;
      if (options.category && options.category !== 'all' && entry.category !== options.category) return false;
      if (!q) return true;
      const haystack = normalizeTerm([
        entry.term, ...(entry.variants || []), ...(entry.banglish || []),
        ...(entry.aliases || []), entry.meaning || '', ...(entry.examples || []), entry.category
      ].join(' '));
      return haystack.includes(q);
    }).sort((a, b) => {
      if (a.approved !== b.approved) return a.approved ? -1 : 1;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }

  async getApprovedVocabulary(): Promise<BengaliVocabularyEntry[]> {
    await this.ensureLoaded();
    return this.state!.entries.filter(entry => entry.approved).map(entry => ({
      id: entry.id, term: entry.term, variants: entry.variants,
      banglish: entry.banglish, aliases: entry.aliases,
      category: entry.category, register: entry.register,
      meaning: entry.meaning, examples: entry.examples,
      source: entry.source, approved: true
    }));
  }

  async exportJson(pretty = true): Promise<string> {
    await this.ensureLoaded();
    return JSON.stringify(this.state, null, pretty ? 2 : 0);
  }

  async importJsonBackup(json: string): Promise<AddCandidatesResult> {
    await this.ensureLoaded();
    let parsed: Partial<CorpusDatabaseState>;
    try { parsed = JSON.parse(json) as Partial<CorpusDatabaseState>; }
    catch { throw new Error('The selected backup is not valid JSON.'); }
    if (!Array.isArray(parsed.entries)) throw new Error('Invalid corpus backup: entries array is missing.');

    if (Array.isArray(parsed.documents)) {
      const known = new Set(this.state!.documents.map(doc => doc.id));
      for (const doc of parsed.documents) if (doc?.id && !known.has(doc.id)) this.state!.documents.push(doc);
    }

    let added = 0, merged = 0, skipped = 0;
    for (const incoming of parsed.entries) {
      if (!incoming?.term) { skipped++; continue; }
      const key = normalizeTerm(incoming.term);
      if (!key) { skipped++; continue; }
      const existing = this.state!.entries.find(entry => entry.normalizedKey === key);
      if (existing) {
        existing.variants = uniqueStrings([...existing.variants, ...(incoming.variants || [])]);
        existing.banglish = uniqueStrings([...(existing.banglish || []), ...(incoming.banglish || [])]);
        existing.aliases = uniqueStrings([...(existing.aliases || []), ...(incoming.aliases || [])]);
        existing.examples = uniqueStrings([...(existing.examples || []), ...(incoming.examples || [])]);
        existing.sourceDocumentIds = [...new Set([...existing.sourceDocumentIds, ...(incoming.sourceDocumentIds || [])])];
        existing.sourceSnippets = uniqueStrings([...existing.sourceSnippets, ...(incoming.sourceSnippets || [])]);
        if (!existing.meaning && incoming.meaning) existing.meaning = incoming.meaning;
        merged++;
      } else {
        const now = new Date().toISOString();
        this.state!.entries.push({
          ...incoming, id: makeId('term'), normalizedKey: key,
          variants: incoming.variants || [], banglish: incoming.banglish || [],
          aliases: incoming.aliases || [], examples: incoming.examples || [],
          sourceDocumentIds: incoming.sourceDocumentIds || [],
          sourceSnippets: incoming.sourceSnippets || [],
          approved: Boolean(incoming.approved),
          reviewStatus: incoming.approved ? 'approved' : 'pending',
          confidence: incoming.confidence ?? 0.4,
          createdAt: incoming.createdAt || now, updatedAt: now
        } as CorpusVocabularyRecord);
        added++;
      }
    }
    await this.persist();
    return { added, merged, skipped };
  }
}
