import type { JsonStorageAdapter } from '@nibhrito/bengali-corpus';

const DATABASE_NAME = 'nibhrito-local-corpus';
const DATABASE_VERSION = 1;
const STORE_NAME = 'json-documents';

function openDatabase(): Promise<IDBDatabase> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.reject(new Error('Persistent browser storage is unavailable in this WebView.'));
  }

  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open local corpus storage.'));
    request.onblocked = () => reject(new Error('Corpus storage upgrade is blocked by another open Nibhrito tab.'));
  });
}

/** Stores the complete corpus state as one JSON document inside Android WebView IndexedDB. */
export class IndexedDbJsonStorage implements JsonStorageAdapter {
  async read(key: string): Promise<string | null> {
    const database = await openDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, 'readonly');
        const request = transaction.objectStore(STORE_NAME).get(key);
        request.onsuccess = () => resolve(typeof request.result === 'string' ? request.result : null);
        request.onerror = () => reject(request.error || new Error('Could not read the corpus JSON.'));
        transaction.onabort = () => reject(transaction.error || new Error('Corpus read was aborted.'));
      });
    } finally {
      database.close();
    }
  }

  async write(key: string, contents: string): Promise<void> {
    const database = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction(STORE_NAME, 'readwrite');
        transaction.objectStore(STORE_NAME).put(contents, key);
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error || new Error('Could not save the corpus JSON.'));
        transaction.onabort = () => reject(transaction.error || new Error('Corpus save was aborted.'));
      });
    } finally {
      database.close();
    }
  }
}
