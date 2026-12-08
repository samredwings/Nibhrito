import type { CorpusDocumentRecord } from './corpusDatabase';

export interface ImportableDocument {
  name: string;
  uri?: string;
  mimeType?: string;
  size?: number;
  content?: string | ArrayBuffer | Uint8Array;
}
export interface DocumentImportAdapters {
  readText?: (file: ImportableDocument) => Promise<string>;
  readBytes?: (file: ImportableDocument) => Promise<ArrayBuffer | Uint8Array>;
  extractPdfText?: (file: ImportableDocument) => Promise<string>;
  parseWorkbook?: (bytes: ArrayBuffer | Uint8Array, file: ImportableDocument) => Promise<string[][]> | string[][];
}
export interface ExtractedDocument {
  name: string;
  mimeType: string;
  text: string;
  rows?: string[][];
  warnings: string[];
}

function extensionOf(file: ImportableDocument): string {
  return file.name.toLowerCase().match(/\.([a-z0-9]+)$/)?.[1] || '';
}

export function parseCsv(text: string): string[][] {
  const source = (text || '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const sample = source.split('\n').slice(0, 5).join('\n');
  const delimiters = [',', ';', '\t'];
  const delimiter = delimiters.map(candidate => {
    const escaped = candidate === '\t' ? '\\t' : '\\' + candidate;
    return { candidate, count: (sample.match(new RegExp(escaped, 'g')) || []).length };
  }).sort((a, b) => b.count - a.count)[0]?.candidate || ',';

  const rows: string[][] = [];
  let row: string[] = [], field = '', quoted = false;
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') {
      if (quoted && source[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(field.trim()); field = '';
    } else if (char === '\n' && !quoted) {
      row.push(field.trim());
      if (row.some(cell => cell.length > 0)) rows.push(row);
      row = []; field = '';
    } else field += char;
  }
  row.push(field.trim());
  if (row.some(cell => cell.length > 0)) rows.push(row);
  return rows;
}

function rowsToText(rows: string[][]): string {
  return rows.map(row => row.map(cell => (cell || '').trim()).filter(Boolean).join(' | '))
    .filter(Boolean).join('\n');
}
async function getText(file: ImportableDocument, adapters: DocumentImportAdapters): Promise<string> {
  if (typeof file.content === 'string') return file.content;
  if (adapters.readText) return adapters.readText(file);
  throw new Error('No UTF-8 text reader was provided for ' + file.name + '.');
}
async function getBytes(file: ImportableDocument, adapters: DocumentImportAdapters): Promise<ArrayBuffer | Uint8Array> {
  if (file.content instanceof Uint8Array || file.content instanceof ArrayBuffer) return file.content;
  if (adapters.readBytes) return adapters.readBytes(file);
  throw new Error('No binary reader was provided for ' + file.name + '.');
}

export async function extractDocument(
  file: ImportableDocument,
  adapters: DocumentImportAdapters
): Promise<ExtractedDocument> {
  const extension = extensionOf(file);
  const mimeType = file.mimeType || 'application/octet-stream';
  const warnings: string[] = [];

  if (extension === 'pdf' || mimeType === 'application/pdf') {
    if (!adapters.extractPdfText) throw new Error('PDF extraction adapter is missing. Register the Android PDF bridge.');
    const text = await adapters.extractPdfText(file);
    if (!text.trim()) warnings.push('No selectable text found. This may be a scanned PDF; OCR is not enabled.');
    return { name: file.name, mimeType, text, warnings };
  }
  if (extension === 'csv' || mimeType === 'text/csv') {
    const rows = parseCsv(await getText(file, adapters));
    return { name: file.name, mimeType, text: rowsToText(rows), rows, warnings };
  }
  if (extension === 'xlsx' || extension === 'xls' ||
      mimeType.includes('spreadsheet') || mimeType === 'application/vnd.ms-excel') {
    if (!adapters.parseWorkbook) throw new Error('Workbook parser is unavailable. Provide a reviewed XLS/XLSX adapter to enable workbook import.');
    const rows = await adapters.parseWorkbook(await getBytes(file, adapters), file);
    const normalizedRows = rows.map(row => row.map(cell => String(cell ?? '').trim()));
    return { name: file.name, mimeType, text: rowsToText(normalizedRows), rows: normalizedRows, warnings };
  }
  throw new Error('Unsupported document type: ' + file.name + '. Supported formats: PDF and CSV (plus XLS/XLSX when a workbook adapter is configured).');
}

export function createImportedDocumentRecord(
  extracted: ExtractedDocument
): Omit<CorpusDocumentRecord, 'id' | 'importedAt'> {
  return {
    name: extracted.name, mimeType: extracted.mimeType,
    extractedCharacters: extracted.text.length,
    status: extracted.text.trim() ? (extracted.warnings.length ? 'partial' : 'processed') : 'failed',
    note: extracted.warnings.length ? extracted.warnings.join(' ') : undefined
  };
}
