# @nibhrito/bengali-corpus

Bengali language engine and review-based corpus learning package.

## Included features

- Existing Bengali normalization, chunking, writing registers and retrieval.
- JSON persistence through a host-provided storage adapter.
- PDF, XLSX, XLS and CSV extraction interfaces.
- Android document-picker and app-private storage integration points.
- Candidate extraction from structured spreadsheets and repeated phrases.
- Normalized-term deduplication and merging of variants, Banglish forms, examples and source provenance.
- Pending, approved and rejected review states.
- Search, editing, deletion, JSON backup export and backup import.
- Approved learned vocabulary can be passed into the existing retrieval engine.

This is a reusable workspace library, not a standalone Android screen. The Android host supplies file selection, filesystem access and native PDF extraction. This avoids coupling the language package to one React Native version.

## Android host dependencies

Install in the Android application workspace:

    pnpm add react-native-document-picker react-native-fs xlsx

Use react-native-document-picker to select PDF/XLS/XLSX/CSV. Request a copied cache file and pass fileCopyUri as the document URI.

For XLS/XLSX, provide the workbook parser adapter using SheetJS. For CSV, provide a UTF-8 reader. For PDF, register the native bridge in the android folder:
1. Add implementation("com.tom-roush:pdfbox-android:2.0.27.0") to android/app/build.gradle.
2. Copy BengaliPdfExtractorModule.kt and BengaliPdfExtractorPackage.kt into your Android app source package.
3. Change the sample package name to the app's package.
4. Register BengaliPdfExtractorPackage() in MainApplication.
5. Rebuild the Android app.

The PDF bridge extracts selectable text. Scanned/image-only PDFs need OCR; the package returns a warning rather than claiming OCR ran.

## Android adapter example

The following is integration code for the Android host. Adapt the picker API to the version installed in the app.

    import DocumentPicker from 'react-native-document-picker';
    import RNFS from 'react-native-fs';
    import * as XLSX from 'xlsx';
    import { NativeModules } from 'react-native';
    import {
      JsonCorpusDatabase,
      importDocumentsToCorpus,
      type DocumentImportAdapters,
      type ImportableDocument
    } from '@nibhrito/bengali-corpus';

    const databasePath = RNFS.DocumentDirectoryPath + '/bengali-language-database.json';

    const database = new JsonCorpusDatabase({
      read: async () => {
        const exists = await RNFS.exists(databasePath);
        return exists ? RNFS.readFile(databasePath, 'utf8') : null;
      },
      write: async (_key, contents) => {
        const tempPath = databasePath + '.tmp';
        await RNFS.writeFile(tempPath, contents, 'utf8');
        if (await RNFS.exists(databasePath)) await RNFS.unlink(databasePath);
        await RNFS.moveFile(tempPath, databasePath);
      }
    });

    function filePath(uri?: string): string {
      if (!uri) throw new Error('Selected file has no readable URI.');
      return uri.startsWith('file://') ? uri.slice(7) : uri;
    }

    const adapters: DocumentImportAdapters = {
      readText: async (file: ImportableDocument) =>
        RNFS.readFile(filePath(file.uri), 'utf8'),

      readBytes: async (file: ImportableDocument) => {
        const base64 = await RNFS.readFile(filePath(file.uri), 'base64');
        const binary = globalThis.atob(base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return bytes;
      },

      parseWorkbook: (bytes) => {
        const workbook = XLSX.read(bytes, { type: 'array' });
        return workbook.SheetNames.flatMap(sheetName => {
          const sheet = workbook.Sheets[sheetName];
          const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
            header: 1, raw: false, defval: ''
          });
          return rows.map(row => row.map(value => String(value ?? '')));
        });
      },

      extractPdfText: async (file: ImportableDocument) => {
        if (!NativeModules.BengaliPdfExtractor?.extractText) {
          throw new Error('BengaliPdfExtractor native module is not registered.');
        }
        return NativeModules.BengaliPdfExtractor.extractText(file.uri);
      }
    };

    export async function pickAndLearnBengaliDocuments() {
      const picked = await DocumentPicker.pickMultiple({
        type: [
          DocumentPicker.types.pdf,
          DocumentPicker.types.xlsx,
          DocumentPicker.types.xls,
          DocumentPicker.types.csv
        ],
        copyTo: 'cachesDirectory'
      });

      const files: ImportableDocument[] = picked.map(file => ({
        name: file.name || 'unnamed-document',
        uri: file.fileCopyUri || file.uri,
        mimeType: file.type || undefined,
        size: file.size || undefined
      }));

      return importDocumentsToCorpus(files, database, adapters);
    }

## Spreadsheet columns

The first row can contain headers. Supported names include:

| Field | Accepted headers |
|---|---|
| Term | term, word, phrase, expression, শব্দ |
| Meaning | meaning, definition, অর্থ, ব্যাখ্যা |
| Variants | variants, variant, বানানভেদ |
| Banglish | banglish, romanized, transliteration |
| Category | category, type, ধরন, ক্যাটাগরি |
| Register | register, dialect, style, ভাষারীতি |
| Example | example, examples, context, উদাহরণ, প্রসঙ্গ |

Unknown narrative phrases are low-confidence proposals. The learner does not invent explicit meanings or automatically classify unknown words as sexual/profanity. Review before approval.

## Basic API

    const db = new JsonCorpusDatabase(storageAdapter);
    await db.load();

    const report = await importDocumentToCorpus(file, db, adapters);
    const pending = await db.searchEntries('', { status: 'pending' });
    await db.updateEntry(pending[0].id, { meaning: 'Reviewed meaning' });
    await db.approveEntry(pending[0].id);

    const learned = await db.getApprovedVocabulary();
    const matches = retrieveCorpusExcerpts(
      'query', storyChunks, 5, 'mixed',
      [...BENGALI_VOCABULARY, ...learned]
    );

    const backup = await db.exportJson();
    await db.importJsonBackup(backup);

## Data behavior

- New candidates begin in pending review state.
- Duplicate canonical terms are merged; unrelated synonyms are not collapsed automatically.
- Source filename, source document ID and context snippets are retained.
- Editing a term checks for normalized duplicates.
- Approved vocabulary augments retrieval. This does not fine-tune or retrain the language model.
- JSON storage is local to Android when the host supplies app-private storage.
