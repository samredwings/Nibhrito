'use client'

import { FormEvent, ChangeEvent, useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import ApiConnectionForm from '../../components/network/ApiConnectionForm'
import { api, type CharacterSummary, type SessionMode } from '../../lib/api'
import { getApiBaseUrl, isApiConnectionError } from '../../lib/api-config'
import { buildGeneratedStoryPrompt, buildImportedStoryPrompt, MAX_STORY_SOURCE_CHARACTERS } from './story-prompt'
import { retrieveApprovedCorpusChunks } from '../corpus/retrieve-approved-corpus'
import {
  CREATE_FROM_STORY,
  createInitialStoryCastChoices,
  resolveStoryCastChoices,
  type StoryCharacterDraft,
} from './story-mapping'

type StoryMethod = 'generate' | 'import'
type BuilderStage = 'details' | 'cast'

export default function StoryBuilder({ initialCharacterIds = [], initialMode }: { initialCharacterIds?: string[]; initialMode?: Extract<SessionMode, 'STORY_FIRST' | 'ENSEMBLE_FIRST'> }) {
  const [method, setMethod] = useState<StoryMethod>('generate')
  const [stage, setStage] = useState<BuilderStage>('details')
  const [characters, setCharacters] = useState<CharacterSummary[]>([])
  const [charactersLoaded, setCharactersLoaded] = useState(false)
  const [loadingCharacters, setLoadingCharacters] = useState(false)
  const [connectionRequired, setConnectionRequired] = useState(false)
  const [title, setTitle] = useState('A new story')
  const [genre, setGenre] = useState('Fantasy')
  const [setting, setSetting] = useState('')
  const [tone, setTone] = useState('Atmospheric and hopeful')
  const [premise, setPremise] = useState('')
  const [openingLocation, setOpeningLocation] = useState('')
  const [openingBeat, setOpeningBeat] = useState('')
  const [openingTension, setOpeningTension] = useState('')
  const [openingPacing, setOpeningPacing] = useState('In medias res')
  const [narration, setNarration] = useState('Third person')
  const [language, setLanguage] = useState('en')
  const [importedText, setImportedText] = useState('')
  const [importedFileName, setImportedFileName] = useState('')
  const [storyDataSharingConfirmed, setStoryDataSharingConfirmed] = useState(false)
  const [storyCharacters, setStoryCharacters] = useState<StoryCharacterDraft[]>([])
  const [characterChoices, setCharacterChoices] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [createdSessionId, setCreatedSessionId] = useState<string | null>(null)

  useEffect(() => {
    try { getApiBaseUrl() } catch { setConnectionRequired(true) }
  }, [])

  const defaultUser = useMemo(
    () => characters.find((character) => character.isDefaultUser),
    [characters],
  )
  const savedCharacters = useMemo(
    () => characters.filter((character) => !character.isDefaultUser),
    [characters],
  )

  const loadCharacters = useCallback(async () => {
    setLoadingCharacters(true)
    setError(null)
    try {
      const saved = await api.listCharacters()
      setCharacters(saved)
      setCharactersLoaded(true)
    } catch (cause) {
      if (isApiConnectionError(cause)) {
        setConnectionRequired(true)
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not load your saved characters.')
      }
    } finally {
      setLoadingCharacters(false)
    }
  }, [])

  useEffect(() => {
    void loadCharacters()
  }, [loadCharacters])

  const preselectedCharacters = useMemo(
    () => savedCharacters.filter((character) => initialCharacterIds.includes(character.id)),
    [savedCharacters, initialCharacterIds],
  )

  function previewInput() {
    const storyTitle = title.trim() || 'A new story'
    if (method === 'import') {
      if (!importedText.trim()) throw new Error('Upload or paste a story before finding its characters.')
      return { mode: 'IMPORT' as const, title: storyTitle, storyText: importedText, language, allowExternalProcessing: storyDataSharingConfirmed }
    }
    return {
      mode: 'GENERATE' as const,
      title: storyTitle,
      genre,
      setting,
      tone,
      premise,
      narration,
      language,
    }
  }

  async function analyzeStory(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    if (!charactersLoaded || busy) return
    if (method === 'import' && !storyDataSharingConfirmed) {
      setError('Confirm how imported story text is processed before continuing, or choose a local AI provider.')
      return
    }
    setBusy(true)
    setError(null)
    setStatus('Finding the characters in your story…')
    try {
      const preview = await api.prepareStoryCast(previewInput())
      setStoryCharacters(preview.characters)
      // Only profiles explicitly selected in the library are preassigned, and only on exact name matches.
      const preselected = createInitialStoryCastChoices(preview.characters, savedCharacters, initialCharacterIds)
      setCharacterChoices(Object.fromEntries(preview.characters.map((_, index) => [index, preselected[index] ?? CREATE_FROM_STORY])))
      setStage('cast')
      setStatus('')
    } catch (cause) {
      if (isApiConnectionError(cause)) setConnectionRequired(true)
      setError(cause instanceof Error ? cause.message : 'Could not identify the story characters.')
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  function updateStoryChoice(index: number, value: string) {
    setCharacterChoices((previous) => ({ ...previous, [index]: value }))
    setError(null)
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
      setStoryDataSharingConfirmed(false)
      if (title.trim() === 'A new story' || !title.trim()) setTitle(file.name.replace(/\.(txt|md)$/i, ''))
      setStoryCharacters([])
      setStage('details')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not read this story file.')
    }
  }

  async function startStory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !charactersLoaded || storyCharacters.length === 0) return
    if (method === 'import' && !storyDataSharingConfirmed) {
      setError('Confirm how imported story text is processed before continuing, or choose a local AI provider.')
      return
    }
    setBusy(true)
    setError(null)
    setStatus('Preparing the character cast…')

    try {
      const assignments = resolveStoryCastChoices(storyCharacters, characterChoices, characters)
      const participantIds: string[] = []
      const participantDisplayNames: string[] = []
      let userCharacterId: string | undefined
      let userCharacterName: string | undefined

      for (const assignment of assignments) {
        const storyCharacter = assignment.storyCharacter
        if (assignment.kind === 'USER') {
          userCharacterId = assignment.savedCharacter.id
          userCharacterName = storyCharacter.name
          continue
        }

        if (assignment.kind === 'SAVED') {
          participantIds.push(assignment.savedCharacter.id)
          participantDisplayNames.push(storyCharacter.name)
          continue
        }

        const storyContext = method === 'import'
          ? importedText.slice(0, 1400)
          : [premise, setting].filter(Boolean).join(' — ').slice(0, 1400)
        const created = await api.createCharacter({
          name: storyCharacter.name,
          ...(storyCharacter.gender ? { gender: storyCharacter.gender } : {}),
          personality: storyCharacter.personality || `A character in ${title.trim() || 'this story'}. Their personality should stay consistent with their actions and dialogue in the story.`,
          backstory: storyCharacter.backstory || `Story context for ${storyCharacter.name}: ${storyContext || title}.`,
          ...(storyCharacter.voiceStyle ? { voiceStyle: storyCharacter.voiceStyle } : {}),
          language,
        })
        participantIds.push(created.id)
        participantDisplayNames.push(storyCharacter.name)
      }

      if (participantIds.length === 0 && userCharacterId) {
        const storyContext = method === 'import'
          ? importedText.slice(0, 1400)
          : [premise, setting].filter(Boolean).join(' — ').slice(0, 1400)
        const narrator = await api.createCharacter({
          name: `${title.trim() || 'Story'} Narrator`.slice(0, 200),
          personality: 'A clear, unobtrusive narrator who keeps scenes moving and portrays supporting characters consistently.',
          backstory: `Narrates the world and supporting cast for this story: ${storyContext || title}.`,
          roleplayInstructions: 'Narrate the world and all supporting characters. Never write or decide the user-controlled character’s dialogue, thoughts, feelings, choices, consent, or actions.',
          language,
        })
        participantIds.push(narrator.id)
        participantDisplayNames.push('Narrator')
      }

      const storyTitle = title.trim() || 'A new story'
      const promptCharacters = storyCharacters.map((character, index) => ({
        id: `story-character-${index + 1}`,
        name: character.name,
      }))
      const prompt = method === 'generate'
        ? buildGeneratedStoryPrompt({ title: storyTitle, genre, setting, tone, premise, narration, openingLocation, openingBeat, openingTension, openingPacing, characters: promptCharacters, userCharacterName })
        : buildImportedStoryPrompt({ title: storyTitle, importedText, openingLocation, openingBeat, openingTension, openingPacing, characters: promptCharacters, userCharacterName })

      setStatus('Creating your story workspace…')
      const session = await api.createSession({
        title: storyTitle,
        mode: initialMode ?? (storyCharacters.length > 1 ? 'ENSEMBLE_FIRST' : 'STORY_FIRST'),
        language,
        characterIds: participantIds,
        characterDisplayNames: participantDisplayNames,
        ...(userCharacterId ? { userCharacterId, userCharacterName } : {}),
      })
      setCreatedSessionId(session.id)
      setStatus('Writing the opening scene…')

      // Match follow-up chat behavior: inject only locally approved corpus entries
      // selected for this prompt. Retrieval gracefully returns [] when local storage is unavailable.
      const corpusChunks = await retrieveApprovedCorpusChunks(prompt)
      const outcome = await new Promise<{ ok: true } | { ok: false; message: string }>((resolve) => {
        void api.streamReply(session.id, prompt, {
          onToken() { setStatus('Writing the opening scene…') },
          onDone() { resolve({ ok: true }) },
          onError(failure) { resolve({ ok: false, message: failure.message }) },
        }, corpusChunks, method !== 'import' || storyDataSharingConfirmed)
      })

      if (outcome.ok) {
        window.location.assign(`/sessions/view/index.html?id=${encodeURIComponent(session.id)}`)
        return
      }
      setError(`Your story workspace was created, but the opening scene could not be generated: ${outcome.message}`)
      setStatus('Your story is saved.')
    } catch (cause) {
      if (isApiConnectionError(cause)) setConnectionRequired(true)
      setError(cause instanceof Error ? cause.message : 'Could not start this story.')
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
        <p className="intro">Import a story or start with an idea. Nibhrito will identify its characters so you can assign saved profiles or create new ones from the story.</p>
      </section>

      {connectionRequired ? <ApiConnectionForm message="Connect to the Nibhrito API to load saved characters and prepare your story." onConnected={() => { setConnectionRequired(false); void loadCharacters() }} /> : null}

      <section className="story-builder-panel" aria-labelledby="story-cast-heading">
        <div className="story-panel-heading">
          <div><p className="eyebrow">YOUR CHARACTER LIBRARY</p><h2 id="story-cast-heading">Available profiles</h2></div>
          {charactersLoaded ? <span className="story-selection-count">{savedCharacters.length} saved + default user</span> : null}
        </div>
        {!charactersLoaded ? (
          <p className="story-profile-loading">{loadingCharacters ? 'Loading saved characters…' : 'Saved characters are not available yet.'}</p>
        ) : (
          <div className="story-profile-summary">
            <p><strong>{defaultUser?.name ?? 'You'}</strong> is available as the default user character. The user controls this role; the AI will not speak or act for it.</p>
            <p>{savedCharacters.length ? `${savedCharacters.length} saved character profile${savedCharacters.length === 1 ? '' : 's'} can be assigned to story roles.` : 'No other saved character profiles yet. Unassigned story characters will be created automatically from their story details.'}</p>
          </div>
        )}
      </section>

      <section className="story-builder-panel story-method-panel" aria-label="Choose story creation method">
        <div className="story-method-tabs">
          <button type="button" className={method === 'generate' ? 'is-active' : ''} aria-pressed={method === 'generate'} onClick={() => { setMethod('generate'); setStage('details'); setStoryCharacters([]); setError(null) }}><span>✦</span><strong>Generate a story</strong><small>Start with an idea</small></button>
          <button type="button" className={method === 'import' ? 'is-active' : ''} aria-pressed={method === 'import'} onClick={() => { setMethod('import'); setStage('details'); setStoryCharacters([]); setStoryDataSharingConfirmed(false); setError(null) }}><span>↥</span><strong>Import a story</strong><small>Continue existing writing</small></button>
        </div>

        {stage === 'details' ? (
          <form className="story-form" onSubmit={(event) => void analyzeStory(event)}>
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
                <textarea id="story-premise" value={premise} onChange={(event) => setPremise(event.target.value)} maxLength={4000} rows={5} placeholder="What brings the characters together? What secret, conflict, or discovery starts the story?" />
              </>
            ) : (
              <>
                <label htmlFor="story-file">Choose a story file <span>(.txt or .md)</span></label>
                <input id="story-file" className="story-file-input" type="file" accept=".txt,.md,text/plain,text/markdown" onChange={(event) => void readStoryFile(event)} />
                {importedFileName ? <p className="story-file-name">Loaded: {importedFileName}</p> : null}
                <label htmlFor="imported-story">Or paste your story</label>
                <textarea id="imported-story" value={importedText} onChange={(event) => { setImportedText(event.target.value); setStoryCharacters([]); setStoryDataSharingConfirmed(false) }} rows={12} maxLength={MAX_STORY_SOURCE_CHARACTERS} placeholder="Paste the story whose characters you want to assign…" />
                <p className="story-character-limit">{importedText.length.toLocaleString('en-US')} / {MAX_STORY_SOURCE_CHARACTERS.toLocaleString('en-US')} characters.</p>
                <p className="story-privacy-note">Character extraction and story continuation send this text to the selected AI provider. A cloud provider processes it outside this device; choose a local provider to keep it local.</p>
                <label className="story-privacy-confirm"><input type="checkbox" checked={storyDataSharingConfirmed} onChange={(event) => setStoryDataSharingConfirmed(event.target.checked)} /> I understand how imported story text is processed.</label>
              </>
            )}

            <section className="story-opening-controls" aria-labelledby="story-opening-heading">
              <div className="story-opening-heading"><p className="eyebrow">SCENE DIRECTION</p><h3 id="story-opening-heading">Shape the opening moment</h3><p>Optional details guide the first scene. Leave anything blank to let the story find its own direction.</p></div>
              <label htmlFor="story-opening-location">Where should the scene begin? <span>(optional)</span></label>
              <input id="story-opening-location" value={openingLocation} onChange={(event) => setOpeningLocation(event.target.value)} maxLength={300} placeholder="A quiet rooftop above the old city" />
              <label htmlFor="story-opening-beat">What should happen first? <span>(optional)</span></label>
              <textarea id="story-opening-beat" value={openingBeat} onChange={(event) => setOpeningBeat(event.target.value)} maxLength={1200} rows={3} placeholder="A character discovers a message that was never meant to be found…" />
              <label htmlFor="story-opening-tension">What question, conflict or hook should pull us in? <span>(optional)</span></label>
              <textarea id="story-opening-tension" value={openingTension} onChange={(event) => setOpeningTension(event.target.value)} maxLength={800} rows={2} placeholder="Someone knows more than they are willing to admit…" />
              <label htmlFor="story-opening-pacing">Opening pace</label>
              <select id="story-opening-pacing" value={openingPacing} onChange={(event) => setOpeningPacing(event.target.value)}><option>In medias res</option><option>Slow atmospheric build</option><option>Dialogue-led</option><option>Action-led</option><option>Quiet character moment</option></select>
            </section>

            <div className="story-form-footer">
              <div><label htmlFor="story-language">Story language</label><select id="story-language" value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">English</option><option value="bn">বাংলা</option></select></div>
              <span>{charactersLoaded ? 'Saved profiles are ready to assign' : 'Load your saved profiles above first'}</span>
            </div>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            {status ? <p className="story-status" role="status">{status}</p> : null}
            <button className="primary-button story-start-button" type="submit" disabled={busy || !charactersLoaded || (method === 'import' && !importedText.trim())}>{busy ? status || 'Analyzing…' : 'Find story characters'}</button>
          </form>
        ) : (
          <form className="story-form" onSubmit={(event) => void startStory(event)}>
            <div className="story-cast-intro">
              <p className="eyebrow">CAST ASSIGNMENT</p>
              <h2>Who should play each character?</h2>
              <p>Choose a saved profile, assign one role to your default user character, or leave “Create default from story” selected. Unassigned roles are saved as new character profiles using the details below.</p>
            </div>
            {preselectedCharacters.length ? <p className="story-selected-profiles">Selected from your library: <strong>{preselectedCharacters.map((character) => character.name).join(', ')}</strong>. Exact name matches are preassigned; review every role below.</p> : null}
            <div className="story-mapping-list">
              {storyCharacters.map((storyCharacter, index) => {
                const selected = characterChoices[index] || CREATE_FROM_STORY
                const userAlreadyUsed = Object.entries(characterChoices).some(([otherIndex, value]) => Number(otherIndex) !== index && value === defaultUser?.id)
                const usedSavedIds = new Set(Object.entries(characterChoices).filter(([otherIndex]) => Number(otherIndex) !== index).map(([, value]) => value))
                return (
                  <article className="story-mapping-card" key={`${storyCharacter.name}-${index}`}>
                    <div className="story-mapping-heading">
                      <span className="story-character-initial">{storyCharacter.name.trim().slice(0, 1).toLocaleUpperCase()}</span>
                      <div><strong>{storyCharacter.name}</strong>{storyCharacter.gender ? <small>{storyCharacter.gender}</small> : null}</div>
                      <span className="story-mapping-number">CHARACTER {index + 1}</span>
                    </div>
                    {storyCharacter.personality ? <p className="story-mapping-detail"><strong>Personality:</strong> {storyCharacter.personality}</p> : null}
                    {storyCharacter.backstory ? <p className="story-mapping-detail"><strong>Story details:</strong> {storyCharacter.backstory}</p> : null}
                    {storyCharacter.voiceStyle ? <p className="story-mapping-detail"><strong>Voice:</strong> {storyCharacter.voiceStyle}</p> : null}
                    <label htmlFor={`story-character-choice-${index}`}>Use character profile</label>
                    <select id={`story-character-choice-${index}`} value={selected} onChange={(event) => updateStoryChoice(index, event.target.value)}>
                      <option value={CREATE_FROM_STORY}>Create default from story (recommended)</option>
                      {defaultUser ? <option value={defaultUser.id} disabled={userAlreadyUsed}>You — {defaultUser.name} (user-controlled)</option> : null}
                      {savedCharacters.map((saved) => <option key={saved.id} value={saved.id} disabled={usedSavedIds.has(saved.id)}>{saved.name} (saved character)</option>)}
                    </select>
                    <p className="story-mapping-hint">{selected === CREATE_FROM_STORY ? 'A new saved profile will be created from this character’s story details.' : selected === defaultUser?.id ? 'You control this character. The AI will leave their choices and actions to you.' : `Reuse ${characters.find((character) => character.id === selected)?.name ?? 'this saved profile'} and keep ${storyCharacter.name} as their story name.`}</p>
                  </article>
                )
              })}
            </div>
            {error ? <p className="form-error" role="alert">{error}</p> : null}
            {status ? <p className="story-status" role="status">{status}</p> : null}
            <div className="story-mapping-actions">
              <button className="story-secondary-button" type="button" disabled={busy} onClick={() => { setStage('details'); setError(null) }}>Back to story</button>
              <button className="primary-button story-start-button" type="submit" disabled={busy || createdSessionId !== null}>{busy ? status || 'Creating story…' : 'Create characters and start story'}</button>
            </div>
            {createdSessionId && !busy ? <a className="story-recovery-link" href={`/sessions/view/index.html?id=${encodeURIComponent(createdSessionId)}`}>Open the saved story workspace →</a> : null}
          </form>
        )}
      </section>
      <footer>Continuity belongs to you.</footer>
    </main>
  )
}
