'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BENGALI_VOCABULARY,
  JsonCorpusDatabase,
  importDocumentToCorpus,
  type CorpusDocumentRecord,
  type CorpusVocabularyRecord,
  type ReviewStatus,
  type VocabularyCategory
} from '@nibhrito/bengali-corpus';
import { browserDocumentAdapters, readFileForImport } from './document-adapters';
import { IndexedDbJsonStorage } from './indexeddb-storage';

type ViewTab = 'review' | 'sources';
type DraftEntry = {
  term: string;
  meaning: string;
  category: VocabularyCategory;
  variants: string;
  banglish: string;
  examples: string;
};

const CATEGORIES: VocabularyCategory[] = [
  'standard', 'regional', 'slang', 'profanity', 'adult', 'sexual', 'romantic', 'banglish', 'other'
];
const CATEGORY_LABELS: Record<VocabularyCategory, string> = {
  standard: 'Standard', regional: 'Regional', slang: 'Slang', profanity: 'Profanity',
  adult: 'Adult', sexual: 'Sexual terminology', romantic: 'Romantic', banglish: 'Banglish', other: 'Unclassified'
};
const MAX_FILE_BYTES = 35 * 1024 * 1024;

function blankDraft(entry?: CorpusVocabularyRecord): DraftEntry {
  return {
    term: entry?.term || '',
    meaning: entry?.meaning || '',
    category: entry?.category || 'other',
    variants: (entry?.variants || []).join(', '),
    banglish: (entry?.banglish || []).join(', '),
    examples: (entry?.examples || []).join('\n')
  };
}

function downloadText(filename: string, contents: string, mime = 'application/json'): void {
  const blob = new Blob([contents], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function splitValues(value: string): string[] {
  return value.split(/[\n,;|،]+/).map(item => item.trim()).filter(Boolean);
}

export default function CorpusManager() {
  const databaseRef = useRef<JsonCorpusDatabase | null>(null);
  const [ready, setReady] = useState(false);
  const [entries, setEntries] = useState<CorpusVocabularyRecord[]>([]);
  const [totals, setTotals] = useState<CorpusVocabularyRecord[]>([]);
  const [documents, setDocuments] = useState<CorpusDocumentRecord[]>([]);
  const [activeTab, setActiveTab] = useState<ViewTab>('review');
  const [statusFilter, setStatusFilter] = useState<ReviewStatus | 'all'>('pending');
  const [categoryFilter, setCategoryFilter] = useState<VocabularyCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<CorpusVocabularyRecord | null>(null);
  const [draft, setDraft] = useState<DraftEntry>(blankDraft());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    const database = databaseRef.current;
    if (!database) return;
    const state = await database.load();
    setDocuments(state.documents);
    setTotals(await database.searchEntries('', { status: 'all' }));
    setEntries(await database.searchEntries(query, { status: statusFilter, category: categoryFilter }));
  }, [query, statusFilter, categoryFilter]);

  useEffect(() => {
    let active = true;
    const database = new JsonCorpusDatabase(new IndexedDbJsonStorage());
    databaseRef.current = database;
    database.load()
      .then(() => { if (active) setReady(true); })
      .catch(cause => { if (active) setError(cause instanceof Error ? cause.message : 'Could not open the local corpus database.'); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (ready) void refresh().catch(cause => setError(cause instanceof Error ? cause.message : 'Could not refresh the corpus.'));
  }, [ready, refresh]);

  const allEntries = useMemo(() => entries, [entries]);

  async function handleUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!selected.length || !databaseRef.current) return;

    setBusy(true);
    setNotice('');
    setError('');
    const reports: string[] = [];

    try {
      for (const file of selected) {
        const extension = file.name.toLowerCase().split('.').pop();
        if (!['pdf', 'xlsx', 'xls', 'csv'].includes(extension || '')) {
          reports.push(`${file.name}: skipped (unsupported file type)`);
          continue;
        }
        if (file.size > MAX_FILE_BYTES) {
          reports.push(`${file.name}: skipped (larger than 35 MB)`);
          continue;
        }

        setBusyLabel(`Reading ${file.name}…`);
        const importable = await readFileForImport(file);
        setBusyLabel(`Learning from ${file.name}…`);
        const database = databaseRef.current;
        if (!database) throw new Error('Corpus database is not ready.');
        const learned = await importDocumentToCorpus(importable, database, browserDocumentAdapters, BENGALI_VOCABULARY);
        reports.push(file.name + ': ' + learned.added + ' new · ' + learned.merged + ' merged · ' + learned.candidateCount + ' candidates');
        if (learned.warnings.length) reports.push(...learned.warnings.map(warning => 'Note: ' + warning));
      }
      setNotice(reports.join('\n') || 'No supported documents were imported.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Document import failed.');
      await refresh();
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  }

  async function handleBackupImport(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || !databaseRef.current) return;
    try {
      setBusy(true);
      setBusyLabel('Restoring JSON backup…');
      const result = await databaseRef.current.importJsonBackup(await file.text());
      setNotice(`Backup restored: ${result.added} added · ${result.merged} merged · ${result.skipped} skipped.`);
      setError('');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not restore this backup.');
    } finally {
      setBusy(false);
      setBusyLabel('');
    }
  }

  async function exportBackup() {
    if (!databaseRef.current) return;
    try {
      const json = await databaseRef.current.exportJson();
      downloadText(`nibhrito-bengali-corpus-${new Date().toISOString().slice(0, 10)}.json`, json);
      setNotice('JSON database backup exported.');
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Export failed.');
    }
  }

  function startEdit(entry: CorpusVocabularyRecord) {
    setEditing(entry);
    setDraft(blankDraft(entry));
    setError('');
  }

  async function saveEdit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing || !databaseRef.current) return;
    try {
      await databaseRef.current.updateEntry(editing.id, {
        term: draft.term,
        meaning: draft.meaning,
        category: draft.category,
        variants: splitValues(draft.variants),
        banglish: splitValues(draft.banglish),
        examples: splitValues(draft.examples)
      });
      setEditing(null);
      setNotice('Vocabulary entry updated.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this entry.');
    }
  }

  async function setReview(entry: CorpusVocabularyRecord, status: ReviewStatus) {
    if (!databaseRef.current) return;
    try {
      await databaseRef.current.setReviewStatus(entry.id, status);
      setNotice(status === 'approved' ? 'Entry approved and added to the writing vocabulary.' : status === 'rejected' ? 'Entry rejected.' : 'Entry moved to pending.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update review status.');
    }
  }

  async function deleteEntry(entry: CorpusVocabularyRecord) {
    if (!databaseRef.current || !window.confirm(`Delete “${entry.term}” from the corpus?`)) return;
    await databaseRef.current.deleteEntry(entry.id);
    setNotice('Entry deleted.');
    await refresh();
  }

  const approvedCount = totals.filter(entry => entry.approved).length;
  const pendingCount = totals.filter(entry => entry.reviewStatus === 'pending').length;

  return (
    <main className="shell corpus-shell">
      <header className="topbar corpus-topbar">
        <a className="brand" href="/">Nibhrito</a>
        <nav className="workspace-nav" aria-label="Corpus navigation">
          <a className="character-create-link" href="/">Workspace</a>
          <span className="local-label">LOCAL KNOWLEDGE BASE</span>
        </nav>
      </header>

      <section className="corpus-hero">
        <p className="eyebrow">LANGUAGE WORKSPACE / LEARNING</p>
        <h1>Bengali Corpus</h1>
        <p className="intro">Build a searchable vocabulary library from your Bengali reference documents. New expressions stay in review until you approve them.</p>
      </section>

      <section className="corpus-import-panel" aria-labelledby="corpus-import-heading">
        <div className="corpus-import-copy">
          <p className="eyebrow">DOCUMENT LEARNING</p>
          <h2 id="corpus-import-heading">Import reference files</h2>
          <p>PDF, Excel and CSV files are processed locally in this Android app. Your imported text is not uploaded to a server.</p>
          <small>Selectable-text PDFs supported · Scanned PDF OCR is not included · 35 MB per file</small>
        </div>
        <div className="corpus-import-actions">
          <input ref={fileInputRef} className="corpus-hidden-input" type="file" multiple accept=".pdf,.xlsx,.xls,.csv,application/pdf,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={handleUpload} />
          <button className="corpus-primary-button" type="button" disabled={!ready || busy} onClick={() => fileInputRef.current?.click()}>
            {busy ? 'Processing…' : '＋ Choose documents'}
          </button>
          <input ref={backupInputRef} className="corpus-hidden-input" type="file" accept="application/json,.json" onChange={handleBackupImport} />
          <button className="corpus-secondary-button" type="button" disabled={!ready || busy} onClick={() => backupInputRef.current?.click()}>Restore JSON backup</button>
          <button className="corpus-secondary-button" type="button" disabled={!ready || busy} onClick={exportBackup}>Export database</button>
        </div>
      </section>

      {busy ? <div className="corpus-progress" role="status"><span className="corpus-spinner" />{busyLabel || 'Working…'}</div> : null}
      {notice ? <pre className="corpus-notice" role="status">{notice}</pre> : null}
      {error ? <p className="corpus-error" role="alert">{error}</p> : null}

      <section className="corpus-stats" aria-label="Corpus summary">
        <article className="corpus-stat-card"><span>Vocabulary shown</span><strong>{totals.length}</strong><small>Current filters</small></article>
        <article className="corpus-stat-card"><span>Pending shown</span><strong>{pendingCount}</strong><small>Needs your review</small></article>
        <article className="corpus-stat-card"><span>Approved shown</span><strong>{approvedCount}</strong><small>Available to writing engine</small></article>
        <article className="corpus-stat-card"><span>Source documents</span><strong>{documents.length}</strong><small>Stored locally</small></article>
      </section>

      <div className="corpus-tabs" role="tablist" aria-label="Corpus sections">
        <button type="button" role="tab" aria-selected={activeTab === 'review'} className={activeTab === 'review' ? 'active' : ''} onClick={() => setActiveTab('review')}>Vocabulary review</button>
        <button type="button" role="tab" aria-selected={activeTab === 'sources'} className={activeTab === 'sources' ? 'active' : ''} onClick={() => setActiveTab('sources')}>Imported documents</button>
      </div>

      {activeTab === 'review' ? (
        <section className="corpus-library" aria-label="Vocabulary library">
          <div className="corpus-filter-row">
            <label className="corpus-search"><span className="sr-only">Search vocabulary</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search Bengali, Banglish, variants or meaning…" /></label>
            <select aria-label="Filter by review status" value={statusFilter} onChange={event => setStatusFilter(event.target.value as ReviewStatus | 'all')}>
              <option value="pending">Pending review</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All statuses</option>
            </select>
            <select aria-label="Filter by category" value={categoryFilter} onChange={event => setCategoryFilter(event.target.value as VocabularyCategory | 'all')}>
              <option value="all">All categories</option>
              {CATEGORIES.map(category => <option value={category} key={category}>{CATEGORY_LABELS[category]}</option>)}
            </select>
          </div>

          {editing ? (
            <form className="corpus-edit-panel" onSubmit={saveEdit}>
              <div className="row"><div><p className="eyebrow">EDIT VOCABULARY</p><h2>{editing.term}</h2></div><button type="button" className="corpus-icon-button" onClick={() => setEditing(null)} aria-label="Close editor">×</button></div>
              <label>Term<input required value={draft.term} onChange={event => setDraft({ ...draft, term: event.target.value })} /></label>
              <label>Meaning / contextual note<textarea rows={3} value={draft.meaning} onChange={event => setDraft({ ...draft, meaning: event.target.value })} /></label>
              <label>Category<select value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value as VocabularyCategory })}>{CATEGORIES.map(category => <option value={category} key={category}>{CATEGORY_LABELS[category]}</option>)}</select></label>
              <label>Spelling variants<input value={draft.variants} onChange={event => setDraft({ ...draft, variants: event.target.value })} placeholder="Comma-separated" /></label>
              <label>Banglish forms<input value={draft.banglish} onChange={event => setDraft({ ...draft, banglish: event.target.value })} placeholder="Romanized spellings" /></label>
              <label>Examples<textarea rows={3} value={draft.examples} onChange={event => setDraft({ ...draft, examples: event.target.value })} placeholder="One example per line" /></label>
              <div className="corpus-entry-actions"><button className="corpus-primary-button" type="submit">Save changes</button><button className="corpus-secondary-button" type="button" onClick={() => setEditing(null)}>Cancel</button></div>
            </form>
          ) : null}

          {!ready ? <p className="state">Opening local vocabulary database…</p> : null}
          {ready && allEntries.length === 0 ? <div className="corpus-empty"><strong>No matching vocabulary yet</strong><p>Import a reference PDF, spreadsheet or CSV to create review candidates.</p></div> : null}
          <div className="corpus-entry-list">
            {allEntries.map(entry => (
              <article className="corpus-entry-card" key={entry.id}>
                <div className="corpus-entry-main">
                  <div className="corpus-entry-title-row"><h3>{entry.term}</h3><span className={`corpus-status corpus-status-${entry.reviewStatus}`}>{entry.reviewStatus}</span></div>
                  <div className="corpus-chip-row"><span className="corpus-chip">{CATEGORY_LABELS[entry.category]}</span>{entry.register.map(register => <span className="corpus-chip" key={register}>{register}</span>)}<span className="corpus-confidence">{Math.round(entry.confidence * 100)}% confidence</span></div>
                  {entry.meaning ? <p className="corpus-entry-meaning">{entry.meaning}</p> : <p className="corpus-entry-meaning muted">Meaning not verified yet.</p>}
                  {entry.variants.length ? <p className="corpus-entry-meta"><b>Variants:</b> {entry.variants.join(' · ')}</p> : null}
                  {entry.banglish?.length ? <p className="corpus-entry-meta"><b>Banglish:</b> {entry.banglish.join(' · ')}</p> : null}
                  <p className="corpus-entry-meta"><b>Source:</b> {entry.source || 'Unknown document'}</p>
                  {entry.sourceSnippets[0] ? <blockquote className="corpus-source-excerpt">{entry.sourceSnippets[0]}</blockquote> : null}
                </div>
                <div className="corpus-entry-actions">
                  <button type="button" className="corpus-secondary-button" onClick={() => startEdit(entry)}>Edit</button>
                  {entry.reviewStatus !== 'approved' ? <button type="button" className="corpus-primary-button" onClick={() => void setReview(entry, 'approved')}>Approve</button> : <button type="button" className="corpus-secondary-button" onClick={() => void setReview(entry, 'pending')}>Unapprove</button>}
                  {entry.reviewStatus !== 'rejected' ? <button type="button" className="corpus-secondary-button" onClick={() => void setReview(entry, 'rejected')}>Reject</button> : <button type="button" className="corpus-secondary-button" onClick={() => void setReview(entry, 'pending')}>Restore</button>}
                  <button type="button" className="corpus-danger-button" onClick={() => void deleteEntry(entry)}>Delete</button>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <section className="corpus-library" aria-label="Imported documents">
          {documents.length === 0 ? <div className="corpus-empty"><strong>No imported documents</strong><p>Import a PDF, XLS/XLSX or CSV reference file to start building your vocabulary.</p></div> : null}
          <div className="corpus-document-list">
            {documents.map(document => (
              <article className="corpus-document-card" key={document.id}>
                <div className="corpus-document-icon">{document.name.toLowerCase().endsWith('.pdf') ? 'PDF' : document.name.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLS'}</div>
                <div className="corpus-document-copy"><strong>{document.name}</strong><span>{document.extractedCharacters.toLocaleString()} extracted characters · {new Date(document.importedAt).toLocaleString()}</span>{document.note ? <small>{document.note}</small> : null}</div>
                <span className={`corpus-status corpus-status-${document.status === 'processed' ? 'approved' : document.status === 'partial' ? 'pending' : 'rejected'}`}>{document.status}</span>
              </article>
            ))}
          </div>
        </section>
      )}

      <footer className="corpus-footer">Stored in this app’s private IndexedDB. Export a JSON backup before clearing app data or reinstalling.</footer>
    </main>
  );
}
