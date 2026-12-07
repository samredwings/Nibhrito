import {
  BENGALI_VOCABULARY,
  type BengaliVocabularyEntry,
  type BengaliWritingRegister,
  type VocabularyCategory
} from './index';
import {
  JsonCorpusDatabase,
  type ProposedVocabularyCandidate,
  type AddCandidatesResult
} from './corpusDatabase';
import {
  extractDocument,
  createImportedDocumentRecord,
  type DocumentImportAdapters,
  type ImportableDocument
} from './documentImport';

export interface LearningImportResult extends AddCandidatesResult {
  documentId: string;
  fileName: string;
  extractedCharacters: number;
  candidateCount: number;
  warnings: string[];
}
function cleanText(value: string): string {
  return (value || '').normalize('NFC').replace(/[\u200B\u200E\u200F\uFEFF]/g, '').trim();
}
function normalize(value: string): string {
  return cleanText(value).toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
function parseCategory(value: string, fallback: VocabularyCategory): VocabularyCategory {
  const key = normalize(value).replace(/\s/g, '');
  const map: Record<string, VocabularyCategory> = {
    standard: 'standard', regional: 'regional', dialect: 'regional',
    slang: 'slang', colloquial: 'slang', profanity: 'profanity',
    vulgar: 'profanity', adult: 'adult', sexual: 'sexual',
    romantic: 'romantic', banglish: 'banglish', other: 'other',
    আঞ্চলিক: 'regional', কথ্য: 'slang', গালি: 'profanity', যৌন: 'sexual'
  };
  return map[key] || fallback;
}
function registersFor(category: VocabularyCategory): BengaliWritingRegister[] {
  if (category === 'regional') return ['dhakaiya', 'mixed'];
  if (category === 'profanity' || category === 'sexual' || category === 'adult') return ['adult', 'mixed'];
  if (category === 'romantic') return ['adult', 'mixed', 'literary'];
  if (category === 'banglish') return ['standard', 'adult', 'mixed'];
  return ['standard', 'mixed'];
}
function findSeedMatch(term: string, vocabulary: BengaliVocabularyEntry[]): BengaliVocabularyEntry | undefined {
  const key = normalize(term);
  return vocabulary.find(entry =>
    [entry.term, ...(entry.variants || []), ...(entry.aliases || []), ...(entry.banglish || [])]
      .some(value => normalize(value) === key)
  );
}
function splitList(value: string): string[] {
  return (value || '').split(/[|,;،]/).map(part => cleanText(part)).filter(Boolean);
}
function headerIndex(headers: string[], names: string[]): number {
  return headers.findIndex(header => names.includes(normalize(header)));
}
function structuredCandidates(
  rows: string[][],
  sourceDocumentId: string,
  vocabulary: BengaliVocabularyEntry[]
): ProposedVocabularyCandidate[] {
  if (rows.length < 2) return [];
  const headers = rows[0].map(normalize);
  const termIndex = headerIndex(headers, ['term', 'word', 'phrase', 'expression', 'শব্দ', 'মূলশব্দ']);
  if (termIndex < 0) return [];
  const meaningIndex = headerIndex(headers, ['meaning', 'definition', 'অর্থ', 'মানে', 'ব্যাখ্যা']);
  const variantsIndex = headerIndex(headers, ['variants', 'variant', 'alternative spellings', 'বানানভেদ']);
  const banglishIndex = headerIndex(headers, ['banglish', 'romanized', 'transliteration']);
  const categoryIndex = headerIndex(headers, ['category', 'type', 'ধরন', 'ক্যাটাগরি']);
  const registerIndex = headerIndex(headers, ['register', 'dialect', 'style', 'ভাষারীতি']);
  const exampleIndex = headerIndex(headers, ['example', 'examples', 'context', 'উদাহরণ', 'প্রসঙ্গ']);

  const result: ProposedVocabularyCandidate[] = [];
  for (const row of rows.slice(1)) {
    const term = cleanText(row[termIndex] || '');
    if (term.length < 2) continue;
    const seed = findSeedMatch(term, vocabulary);
    const category = categoryIndex >= 0
      ? parseCategory(row[categoryIndex] || '', seed?.category || 'other')
      : (seed?.category || 'other');
    const registerText = registerIndex >= 0 ? normalize(row[registerIndex] || '') : '';
    const customRegisters = (['standard', 'dhakaiya', 'adult', 'mixed', 'literary'] as string[])
      .filter(value => registerText.includes(value)) as BengaliWritingRegister[];

    result.push({
      term,
      variants: variantsIndex >= 0 ? splitList(row[variantsIndex] || '') : (seed?.variants || []),
      banglish: banglishIndex >= 0 ? splitList(row[banglishIndex] || '') : (seed?.banglish || []),
      category,
      register: customRegisters.length ? customRegisters : (seed?.register || registersFor(category)),
      meaning: meaningIndex >= 0 ? cleanText(row[meaningIndex] || '') : (seed?.meaning || ''),
      examples: exampleIndex >= 0 && row[exampleIndex] ? [cleanText(row[exampleIndex])] : [],
      sourceDocumentId,
      sourceSnippet: row.join(' | ').slice(0, 700),
      confidence: 0.95
    });
  }
  return result;
}

const STOPWORDS = new Set([
  'এবং', 'অথবা', 'কিন্তু', 'তবে', 'যদি', 'তাহলে', 'আমি', 'আমরা', 'তুমি',
  'তোমরা', 'আপনি', 'সে', 'তারা', 'এই', 'ওই', 'সেই', 'একটি', 'একটা',
  'জন্য', 'থেকে', 'সঙ্গে', 'সাথে', 'করে', 'করা', 'হয়', 'হয়েছে', 'ছিল',
  'আছে', 'নেই', 'না', 'হ্যাঁ', 'তার', 'তাদের', 'আমার', 'তোমার', 'যে',
  'কি', 'কী', 'কেন', 'কখন', 'কোথায়', 'এখানে', 'সেখানে', 'আর', 'খুব',
  'অনেক', 'কিছু', 'সব', 'সবাই', 'মতো', 'দিকে', 'উপর', 'নিচে', 'ভিতরে'
]);
function repeatedPhraseCandidates(
  text: string,
  sourceDocumentId: string,
  vocabulary: BengaliVocabularyEntry[]
): ProposedVocabularyCandidate[] {
  // Split on whitespace, not Bengali code-point ranges: vowel signs and
  // conjuncts can otherwise be split into meaningless fragments.
  const counts = new Map<string, { lines: Set<string>; snippet: string }>();
  const lines = [...new Set(text.split(/\n+/).map(line => line.trim()).filter(Boolean))];

  for (const line of lines) {
    const words = line.split(/\s+/)
      .map(word => word.replace(/^[^\p{L}\p{M}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, ''))
      .filter(word => word.length >= 2 && /[\u0980-\u09FF]/.test(word));

    // Only multi-word phrases are inferred. A single isolated token is too
    // ambiguous to classify reliably without a structured vocabulary sheet.
    for (let size = 2; size <= 3; size++) {
      for (let i = 0; i <= words.length - size; i++) {
        const phrase = words.slice(i, i + size).join(' ');
        const key = normalize(phrase);
        if (!key || findSeedMatch(phrase, vocabulary)) continue;
        const current = counts.get(key);
        if (current) current.lines.add(line);
        else counts.set(key, { lines: new Set([line]), snippet: line.slice(0, 700) });
      }
    }
  }

  const candidates: ProposedVocabularyCandidate[] = [];
  for (const [term, info] of counts) {
    if (info.lines.size < 2) continue;
    candidates.push({
      term,
      category: 'other',
      register: ['standard', 'mixed'],
      sourceDocumentId,
      sourceSnippet: info.snippet,
      examples: [...info.lines].slice(0, 5),
      confidence: Math.min(0.7, 0.4 + info.lines.size * 0.05)
    });
  }
  return candidates.slice(0, 300);
}

function knownVocabularyCandidates(
  text: string,
  sourceDocumentId: string,
  vocabulary: BengaliVocabularyEntry[]
): ProposedVocabularyCandidate[] {
  const lines = text.split(/\n+/).map(line => line.trim()).filter(Boolean);
  const result: ProposedVocabularyCandidate[] = [];
  for (const entry of vocabulary) {
    const forms = [entry.term, ...(entry.variants || []), ...(entry.aliases || []), ...(entry.banglish || [])];
    const snippets = lines.filter(line => {
      const lineKey = normalize(line);
      return forms.some(form => {
        const key = normalize(form);
        return key.length > 1 && (' ' + lineKey + ' ').includes(' ' + key + ' ');
      });
    });
    if (!snippets.length) continue;
    result.push({
      term: entry.term, variants: entry.variants || [],
      banglish: entry.banglish || [], aliases: entry.aliases || [],
      category: entry.category, register: entry.register,
      meaning: entry.meaning || '', examples: snippets.slice(0, 5),
      sourceDocumentId, sourceSnippet: snippets[0].slice(0, 700), confidence: 0.9
    });
  }
  return result;
}

/**
 * Creates review proposals from spreadsheet columns and repeated expressions.
 * Unknown terms are never guessed to be sexual/profanity; they remain category "other".
 */
export function extractVocabularyCandidates(input: {
  text: string;
  rows?: string[][];
  sourceDocumentId: string;
  vocabulary?: BengaliVocabularyEntry[];
}): ProposedVocabularyCandidate[] {
  const vocabulary = input.vocabulary || BENGALI_VOCABULARY;
  const all: ProposedVocabularyCandidate[] = [];
  if (input.rows?.length) all.push(...structuredCandidates(input.rows, input.sourceDocumentId, vocabulary));
  all.push(...knownVocabularyCandidates(input.text, input.sourceDocumentId, vocabulary));
  all.push(...repeatedPhraseCandidates(input.text, input.sourceDocumentId, vocabulary));

  const deduped = new Map<string, ProposedVocabularyCandidate>();
  for (const candidate of all) {
    const key = normalize(candidate.term);
    if (!key) continue;
    const previous = deduped.get(key);
    if (!previous) deduped.set(key, candidate);
    else {
      previous.variants = [...new Set([...(previous.variants || []), ...(candidate.variants || [])])];
      previous.examples = [...new Set([...(previous.examples || []), ...(candidate.examples || [])])].slice(0, 10);
      previous.confidence = Math.max(previous.confidence || 0, candidate.confidence || 0);
      if (!previous.meaning && candidate.meaning) previous.meaning = candidate.meaning;
      if (previous.category === 'other' && candidate.category !== 'other') {
        previous.category = candidate.category;
        previous.register = candidate.register;
      }
    }
  }
  return [...deduped.values()];
}

export async function importDocumentToCorpus(
  file: ImportableDocument,
  database: JsonCorpusDatabase,
  adapters: DocumentImportAdapters,
  vocabulary: BengaliVocabularyEntry[] = BENGALI_VOCABULARY
): Promise<LearningImportResult> {
  let extracted;
  try { extracted = await extractDocument(file, adapters); }
  catch (error) {
    await database.addDocument({
      name: file.name, mimeType: file.mimeType || 'application/octet-stream',
      extractedCharacters: 0, status: 'failed',
      note: error instanceof Error ? error.message : String(error)
    });
    throw error;
  }
  const documentId = await database.addDocument(createImportedDocumentRecord(extracted));
  const candidates = extractVocabularyCandidates({
    text: extracted.text, rows: extracted.rows, sourceDocumentId: documentId, vocabulary
  });
  const result = await database.addCandidates(candidates);
  return {
    ...result, documentId, fileName: file.name,
    extractedCharacters: extracted.text.length,
    candidateCount: candidates.length, warnings: extracted.warnings
  };
}

export async function importDocumentsToCorpus(
  files: ImportableDocument[],
  database: JsonCorpusDatabase,
  adapters: DocumentImportAdapters,
  vocabulary: BengaliVocabularyEntry[] = BENGALI_VOCABULARY
): Promise<LearningImportResult[]> {
  const results: LearningImportResult[] = [];
  for (const file of files) {
    results.push(await importDocumentToCorpus(file, database, adapters, vocabulary));
  }
  return results;
}

export async function getApprovedLearningVocabulary(
  database: JsonCorpusDatabase
): Promise<BengaliVocabularyEntry[]> {
  return database.getApprovedVocabulary();
}
