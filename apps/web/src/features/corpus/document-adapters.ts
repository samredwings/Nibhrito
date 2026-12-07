import * as XLSX from 'xlsx';
import { type DocumentImportAdapters, type ImportableDocument } from '@nibhrito/bengali-corpus';

function bytesFrom(document: ImportableDocument): Uint8Array {
  const content = document.content;
  if (content instanceof Uint8Array) return content;
  if (content instanceof ArrayBuffer) return new Uint8Array(content);
  throw new Error(`No binary content was supplied for ${document.name}.`);
}

export async function extractPdfText(document: ImportableDocument): Promise<string> {
  const bytes = bytesFrom(document);
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
  const loadingTask = pdfjs.getDocument({
    data: bytes,
    useWorkerFetch: false,
    stopAtErrors: false
  });
  const pdf = await loadingTask.promise;
  const pages: string[] = [];

  try {
    if (pdf.numPages > 300) {
      throw new Error('This PDF contains more than 300 pages. Split it into smaller files before importing.');
    }
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const line = content.items
        .map(item => ('str' in item ? item.str : ''))
        .filter(Boolean)
        .join(' ');
      pages.push(line);
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }

  return pages.join('\n');
}

export const browserDocumentAdapters: DocumentImportAdapters = {
  readText: async document => {
    if (typeof document.content === 'string') return document.content;
    throw new Error(`No text content was supplied for ${document.name}.`);
  },
  readBytes: async document => bytesFrom(document),
  extractPdfText,
  parseWorkbook: async bytes => {
    const workbook = XLSX.read(bytes, { type: 'array', cellDates: false });
    const result: string[][] = [];
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) continue;
      const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
        header: 1,
        raw: false,
        defval: ''
      });
      for (const row of rows) {
        result.push(row.map(value => String(value ?? '').trim()));
      }
    }
    return result;
  }
};

export async function readFileForImport(file: File): Promise<ImportableDocument> {
  const extension = file.name.toLowerCase().split('.').pop();
  if (extension === 'csv') {
    const text = await file.text();
    return { name: file.name, mimeType: file.type || 'text/csv', size: file.size, content: text };
  }
  return {
    name: file.name,
    mimeType: file.type || mimeFromExtension(file.name),
    size: file.size,
    content: await file.arrayBuffer()
  };
}

function mimeFromExtension(name: string): string {
  const extension = name.toLowerCase().split('.').pop();
  if (extension === 'pdf') return 'application/pdf';
  if (extension === 'csv') return 'text/csv';
  if (extension === 'xlsx') return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  if (extension === 'xls') return 'application/vnd.ms-excel';
  return 'application/octet-stream';
}
