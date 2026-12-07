'use client'

import { FormEvent, ChangeEvent, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import ApiConnectionForm from '../../components/network/ApiConnectionForm'
import { api, setPin as setApiPin, type CharacterSummary } from '../../lib/api'
import { getApiBaseUrl, isApiConnectionError } from '../../lib/api-config'
import { buildGeneratedStoryPrompt, buildImportedStoryPrompt, MAX_STORY_SOURCE_CHARACTERS } from './story-prompt'

type StoryMethod = 'generate' | 'import'

export default function StoryBuilder() {
  const [method, setMethod] = useState<StoryMethod>('generate')
  const [pin, setPin] = useState('')
  const [characters, setCharacters] = useState<CharacterSummary[]>([])
  const [charactersLoaded, setCharactersLoaded] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [loadingCharacters, setLoadingCharacters] = useState(false)
  const [connectionRequired, setConnectionRequired] = useState(false)
  const [title, setTitle] = useState('A new story')
  const [genre, setGenre] = useState('Fantasy')
  const [setting, setSetting] = useState('')
  const [tone, setTone] = useState('Atmospheric and hopeful')
  const [premise, setPremise] = useState('')
  const [narration, setNarration] = useState('Third person')
  const [language, setLanguage] = useState('en')
  const [importedText, setImportedText] = useState('')
  const [importedFileName, setImportedFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [createdSessionId, setCreatedSessionId] = useState<string | null>(null)

  useEffect(() => {
    try { getApiBaseUrl() } catch { setConnectionRequired(true) }
  }, [])

  const selectedCharacters = useMemo(
    () => selectedIds.map((id) => characters.find((character) => character.id === id)).filter((character): character is CharacterSummary => Boolean(character)),
    [characters, selectedIds],
  )

  async function loadCharacters() {
    if (!pin.trim() || loadingCharacters) return
    setLoadingCharacters(true)
    setError(null)
    setApiPin(pin)
    try {
      const saved = await api.listCharacters()
      setCharacters(saved)
      setSelectedIds((previous) => previous.filter((id) => saved.some((character) => character.id === id)))
      setCharactersLoaded(true)
    } catch (cause) {
      if (isApiConnectionError(cause)) {
        setConnectionRequired(true)
      } else if (cause instanceof Error && 'status' in cause && (cause as { status: number }).status === 401) {
        setError('That local PIN was not accepted. Check it and try again.')
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not load your saved characters.')
      }
    } finally {
      setLoadingCharacters(false)
    }
  }

  function toggleCharacter(id: string) {
    setSelectedIds((previous) => {
      if (previous.includes(id)) return previous.filter((selected) => selected !== id)
      if (previous.length >= 8) {
        setError('A story can include up to eight saved characters.')
        return previous
      }
      setError(null)
      return [...previous, id]
    })
  }

  async function readStoryFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    setError(null)
    const lowerName = file.name.toLocaleLowerCase()
    if (!lowerName.endsWith('.txt') && !lowerName.endsWith('.md') && file.type !== 'text/plain' && file.type !== 'text/markdown') {
      setError('Choose a .txt or .md story file.')
      event.target.value = ''
      return
    }
    if (file.size > MAX_STORY_SOURCE_CHARACTERS * 4) {
      setError(`The imported story must be ${MAX_STORY_SOURCE_CHARACTERS.toLocaleString('en-US')} characters or fewer.`)
      event.target.value = ''
      return
    }
    try {
      const text = await file.text()
      if (text.length > MAX_STORY_SOURCE_CHARACTERS) throw new Error(`The imported story must be ${MAX_STORY_SOURCE_CHARACTERS.toLocaleString('en-US')} characters or fewer.`)
      setImportedText(text)
      setImportedFileName(file.name)
      if (title.trim() === 'A new story' || !title.trim()) setTitle(file.name.replace(/\.(txt|md)$/i, ''))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read this story file.')
    }
  }

  async function startStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !charactersLoaded || !pin || selectedCharacters.length === 0) return
    setBusy(true)
    setError(null)
    setStatus('Preparing your story…')
    setApiPin(pin)

    try {
      const storyTitle = title.trim() || 'A new story'
      const prompt = method === 'generate'
        ? buildGeneratedStoryPrompt({ title: storyTitle, genre, setting, tone, premise, narration, characters: selectedCharacters })
        : buildImportedStoryPrompt({ title: storyTitle, importedText, characters: selectedCharacters })
      const session = await api.createSession({
        title: storyTitle,
        mode: selectedCharacters.length > 1 ? 'ENSEMBLE_FIRST' : 'STORY_FIRST',
        language,
        characterIds: selectedCharacters.map((character) => character.id),
      })
      setCreatedSessionId(session.id)
      setStatus('Writing the opening scene…')

      const outcome = await new Promise<{ ok: true } | { ok: false; message: string }>((resolve) => {
        void api.streamReply(session.id, prompt, {
          onToken() { setStatus('Writing the opening scene…') },
          onDone() { resolve({ ok: true }) },
          onError(failure) { resolve({ ok: false, message: failure.message }) },
        })
      })

      if (outcome.ok) {
        window.location.assign(`/sessions/view/index.html?id=${encodeURIComponent(session.id)}`)
        return
      }
      setError(`Your story workspace was created, but the opening scene could not be generated: ${outcome.message}`)
      setStatus('Your story is saved.')
    } catch (cause) {
      if (isApiConnectionError(cause)) {
        setConnectionRequired(true)
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not start this story.')
      }
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="shell story-builder">
      <header className="topbar"><Link className="brand" href="/">Nibhrito</Link><span className="local-label">PRIVATE · LOCAL-FIRST</span></header>
      <section className="story-builder-hero">
        <p className="eyebrow">A NEW CHAPTER</p>
        <h1>How should your story begin?</h1>
        <p className="intro">Bring an existing story into Nibhrito or create a new one. Your saved characters come with you.</p>
      </section>

      {connectionRequired ? <ApiConnectionForm message="Connect to the Nibhrito API to load your saved characters and start a story." onConnected={() => { setConnectionRequired(false); void loadCharacters() }} /> : null}

      <section className="story-builder-panel" aria-labelledby="story-cast-heading">
        <div className="story-panel-heading">
          <div><p className="eyebrow">YOUR CHARACTER LIBRARY</p><h2 id="story-cast-heading">Choose your cast</h2></div>
          {charactersLoaded ? <span className="story-selection-count">{selectedIds.length}/8 selected</span> : null}
        </div>
        {!charactersLoaded ? (
          <form className="story-pin-form" onSubmit={(event) => { event.preventDefault(); void loadCharacters() }}>
            <label htmlFor="story-pin">Local PIN</label>
            <div><input id="story-pin" type="password" autoComplete="current-password" value={pin} onChange={(event) => setPin(event.target.value)} required /><button type="submit" disabled={loadingCharacters || !pin.trim()}>{loadingCharacters ? 'Loading…' : 'Load saved characters'}</button></div>
            <p>Your saved character profiles are loaded from your private Nibhrito server.</p>
          </form>
        ) : characters.length === 0 ? (
          <div className="story-empty-characters"><p>No saved characters were found on this server. Create a character first, or build a fresh cast to start a conversation.</p><div className="story-empty-actions"><Link href="/characters/new/">Create a character</Link><a href="/sessions/view/index.html?id=new-cast">Build a new cast</a><button type="button" className="story-secondary-button" onClick={() => void loadCharacters()}>Refresh character library</button></div></div>
        ) : (
          <>
            <div className="story-character-grid">
              {characters.map((character) => {
                const selected = selectedIds.includes(character.id)
                return (
                  <label className={`story-character-card${selected ? ' is-selected' : ''}`} key={character.id}>
                    <input type="checkbox" checked={selected} onChange={() => toggleCharacter(character.id)} disabled={!selected && selectedIds.length >= 8} />
                    <span className="story-character-initial">{character.name.trim().slice(0, 1).toLocaleUpperCase()}</span>
                    <span className="story-character-copy"><strong>{character.name}</strong><small>{character.age ? `Age ${character.age}` : 'Age not set'}{character.isTemplate ? ' · Template' : ''}</small>{character.personality ? <small>{character.personality}</small> : <small>No personality notes yet</small>}</span>
                    <span className="story-character-check" aria-hidden="true">{selected ? '✓' : '+'}</span>
                  </label>
                )
              })}
            </div>
            <div className="story-library-footer"><p>Select one lead character or up to eight characters for an ensemble. The saved profiles are reused; no duplicate characters are created.</p><button type="button" className="story-text-button" onClick={() => void loadCharacters()} disabled={loadingCharacters}>Refresh</button></div>
            <p className="story-new-cast-link">Want to create a fresh cast instead? <a href="/sessions/view/index.html?id=new-cast">Build a new cast</a></p>
          </>
        )}
      </section>

      <section className="story-builder-panel story-method-panel" aria-label="Choose story creation method">
        <div className="story-method-tabs">
          <button type="button" className={method === 'generate' ? 'is-active' : ''} aria-pressed={method === 'generate'} onClick={() => setMethod('generate')}><span>✦</span><strong>Generate a story</strong><small>Start with an idea</small></button>
          <button type="button" className={method === 'import' ? 'is-active' : ''} aria-pressed={method === 'import'} onClick={() => setMethod('import')}><span>↥</span><strong>Import a story</strong><small>Continue existing writing</small></button>
        </div>
        <form className="story-form" onSubmit={(event) => void startStory(event)}>
          <label htmlFor="story-title">Story title</label>
          <input id="story-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={300} required />

          {method === 'generate' ? (
            <>
              <div className="story-form-two-column">
                <div><label htmlFor="story-genre">Genre</label><select id="story-genre" value={genre} onChange={(event) => setGenre(event.target.value)}><option>Fantasy</option><option>Romance</option><option>Mystery</option><option>Science fiction</option><option>Adventure</option><option>Drama</option><option>Slice of life</option><option>Thriller</option><option>Historical fiction</option></select></div>
                <div><label htmlFor="story-narration">Narration</label><select id="story-narration" value={narration} onChange={(event) => setNarration(event.target.value)}><option>Third person</option><option>First person</option><option>Alternating viewpoints</option></select></div>
              </div>
              <label htmlFor="story-setting">Setting <span>(optional)</span></label>
              <input id="story-setting" value={setting} onChange={(event) => setSetting(event.target.value)} maxLength={500} placeholder="A floating city above a stormy sea" />
              <label htmlFor="story-tone">Tone <span>(optional)</span></label>
              <input id="story-tone" value={tone} onChange={(event) => setTone(event.target.value)} maxLength={300} placeholder="Atmospheric, funny, hopeful…" />
              <label htmlFor="story-premise">Your idea <span>(optional)</span></label>
              <textarea id="story-premise" value={premise} onChange={(event) => setPremise(event.target.value)} maxLength={4000} rows={5} placeholder="What brings these characters together? What secret, conflict, or discovery starts the story?" />
            </>
          ) : (
            <>
              <label htmlFor="story-file">Choose a story file <span>(.txt or .md)</span></label>
              <input id="story-file" className="story-file-input" type="file" accept=".txt,.md,text/plain,text/markdown" onChange={(event) => void readStoryFile(event)} />
              {importedFileName ? <p className="story-file-name">Loaded: {importedFileName}</p> : null}
              <label htmlFor="imported-story">Or paste your story</label>
              <textarea id="imported-story" value={importedText} onChange={(event) => { setImportedText(event.target.value); setError(null) }} rows={12} maxLength={MAX_STORY_SOURCE_CHARACTERS} placeholder="Paste the story you want to continue…" />
              <p className="story-character-limit">{importedText.length.toLocaleString('en-US')} / {MAX_STORY_SOURCE_CHARACTERS.toLocaleString('en-US')} characters. The original text is preserved as story context.</p>
            </>
          )}

          <div className="story-form-footer">
            <div><label htmlFor="story-language">Story language</label><select id="story-language" value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">English</option><option value="bn">বাংলা</option></select></div>
            <span>{selectedCharacters.length ? `${selectedCharacters.length} saved ${selectedCharacters.length === 1 ? 'character' : 'characters'} attached` : 'Choose at least one character above'}</span>
          </div>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          {status ? <p className="story-status" role="status">{status}</p> : null}
          <button className="primary-button story-start-button" type="submit" disabled={busy || !charactersLoaded || selectedCharacters.length === 0 || (method === 'import' && !importedText.trim()) || Boolean(createdSessionId)}>{busy ? status || 'Starting…' : method === 'generate' ? 'Generate opening scene' : 'Import and continue story'}</button>
          {createdSessionId && !busy ? <a className="story-recovery-link" href={`/sessions/view/index.html?id=${encodeURIComponent(createdSessionId)}`}>Open the saved story workspace →</a> : null}
        </form>
      </section>
      <footer>Continuity belongs to you.</footer>
    </main>
  )
}
