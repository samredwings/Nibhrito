'use client'

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { api, type ChatMessage, type SessionSummary, type IntimateScenePayload, type SessionMode } from '../../../lib/api'
import StoryBuilder from '../../../features/stories/StoryBuilder'
import { CarnalRouletteStage } from '../../../features/scene/CarnalRouletteStage'
import { getApiBaseUrl, isApiConnectionError } from '../../../lib/api-config'
import ApiConnectionForm from '../../../components/network/ApiConnectionForm'
import { createCharacterCast, createInitialCharacterDrafts, isValidCharacterDrafts, type CharacterDraft } from '../../../features/scene/character-cast'
import { retrieveApprovedCorpusChunks } from '../../../features/corpus/retrieve-approved-corpus'


function CreateConversation() {
  const [characters, setCharacters] = useState<CharacterDraft[]>(createInitialCharacterDrafts())
  const nextCharacterKey = useRef(3)
  const [title, setTitle] = useState('A new story')
  const [language, setLanguage] = useState('en')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [connectionRequired, setConnectionRequired] = useState(false)

  useEffect(() => {
    try { getApiBaseUrl() } catch { setConnectionRequired(true) }
  }, [])

  async function createConversation() {
    if (!isValidCharacterDrafts(characters) || busy) return
    setBusy(true)
    setError(null)
    try {
      const characterIds = await createCharacterCast(characters, language, api.createCharacter)
      const castNames = characters.map((character) => character.name.trim())
      const session = await api.createSession({ title: title.trim() || `A story with ${castNames.join(' and ')}`, mode: 'CHARACTER_FIRST', language, characterIds })
      window.location.assign(`/sessions/view/index.html?id=${encodeURIComponent(session.id)}`)
    } catch (cause) {
      if (isApiConnectionError(cause)) {
        setConnectionRequired(true)
        setError(null)
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not create your conversation.')
      }
      setBusy(false)
    }
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void createConversation()
  }

  function updateCharacter(key: string, field: 'name' | 'personality', value: string) {
    setCharacters((current) => current.map((character) => character.key === key ? { ...character, [field]: value } : character))
  }

  function addCharacter() {
    if (characters.length >= 4) return
    const key = `character-${nextCharacterKey.current++}`
    setCharacters((current) => [...current, { key, name: '', personality: '' }])
  }

  function removeCharacter(key: string) {
    setCharacters((current) => current.length > 1 ? current.filter((character) => character.key !== key) : current)
  }

  return (
    <main className="shell">
      <header className="topbar"><Link className="brand" href="/">Nibhrito</Link><span className="local-label">PRIVATE · LOCAL-FIRST</span></header>
      <section className="create-panel">
        <p className="eyebrow">BEGIN A NEW STORY</p>
        <h1>Build your cast</h1>
        <p className="intro">Start with a three-person story: you and two character profiles. Add or remove character profiles to create a cast of up to five people.</p>
        {connectionRequired ? <ApiConnectionForm message="The app needs a reachable API server before it can create a conversation. Enter your computer’s LAN address, or use HTTPS for a hosted server." onConnected={() => { setConnectionRequired(false); void createConversation() }} /> : null}
        <form className="create-form" onSubmit={create}>
          <div className="create-cast-heading">
            <div><strong>Character profiles</strong><span>The player is counted separately from these partners.</span></div>
            <span className="create-cast-count">{characters.length + 1} people</span>
          </div>
          <div className="create-character-list">
            {characters.map((character, index) => (
              <fieldset className="create-character-card" key={character.key}>
                <legend>Character {index + 1}</legend>
                {characters.length > 1 ? <button className="remove-character-button" type="button" onClick={() => removeCharacter(character.key)} aria-label={`Remove character ${index + 1}`} disabled={busy}>Remove</button> : null}
                <label htmlFor={`character-name-${character.key}`}>Name</label>
                <input id={`character-name-${character.key}`} value={character.name} onChange={(event) => updateCharacter(character.key, 'name', event.target.value)} maxLength={200} required placeholder={index === 0 ? 'e.g. Mira' : 'e.g. Arin'} />
                <label htmlFor={`character-personality-${character.key}`}>Personality <span>(optional)</span></label>
                <textarea id={`character-personality-${character.key}`} value={character.personality} onChange={(event) => updateCharacter(character.key, 'personality', event.target.value)} rows={2} placeholder="A few words about who they are…" />
              </fieldset>
            ))}
          </div>
          <button className="add-character-button" type="button" onClick={addCharacter} disabled={busy || characters.length >= 4}>＋ Add character {characters.length >= 4 ? '(maximum reached)' : ''}</button>
          <label htmlFor="session-title">Conversation title</label>
          <input id="session-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={300} required />
          <label htmlFor="language">Language</label>
          <select id="language" value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">English</option><option value="bn">বাংলা</option></select>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="primary-button" type="submit" disabled={busy || !isValidCharacterDrafts(characters)}>{busy ? 'Creating…' : 'Create conversation'}</button>
        </form>
      </section>
    </main>
  )
}


function Conversation({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<SessionSummary | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [allowExternalProcessing, setAllowExternalProcessing] = useState(false)
  const [streaming, setStreaming] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scene, setScene] = useState<IntimateScenePayload | null>(null)
  const [sceneIntensity, setSceneIntensity] = useState(5)
  const [sceneSituation, setSceneSituation] = useState('')
  const [sceneBusy, setSceneBusy] = useState(false)
  const [sceneError, setSceneError] = useState<string | null>(null)
  const [hasOlderMessages, setHasOlderMessages] = useState(false)
  const [loadingOlderMessages, setLoadingOlderMessages] = useState(false)
  const transcriptRef = useRef<HTMLDivElement>(null)
  const previousTranscriptPosition = useRef<{ height: number; top: number } | null>(null)

  const load = useCallback(async () => {
    try {
      const detail = await api.getSession(sessionId)
      setSession(detail)
      setMessages(detail.messages ?? [])
      setHasOlderMessages(Boolean(detail.hasMoreMessages))
      const sceneDetail = await api.getIntimateScene(sessionId)
      setScene(sceneDetail)
      if (sceneDetail.sceneState) setSceneIntensity(sceneDetail.sceneState.intensity)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load this conversation.')
    }
  }, [sessionId])

  useEffect(() => { void load() }, [load])
  useEffect(() => {
    const transcript = transcriptRef.current
    if (!transcript) return
    if (previousTranscriptPosition.current) {
      transcript.scrollTop = previousTranscriptPosition.current.top + transcript.scrollHeight - previousTranscriptPosition.current.height
      previousTranscriptPosition.current = null
    } else {
      transcript.scrollTo({ top: transcript.scrollHeight, behavior: 'smooth' })
    }
  }, [messages, streaming])

  async function loadOlderMessages() {
    const firstMessage = messages[0]
    const transcript = transcriptRef.current
    if (!firstMessage || !transcript || loadingOlderMessages) return
    setLoadingOlderMessages(true)
    previousTranscriptPosition.current = { height: transcript.scrollHeight, top: transcript.scrollTop }
    try {
      const page = await api.getOlderMessages(sessionId, firstMessage.id)
      setMessages((current) => [...page.messages, ...current])
      setHasOlderMessages(Boolean(page.nextCursor))
    } catch (cause) {
      previousTranscriptPosition.current = null
      setError(cause instanceof Error ? cause.message : 'Could not load earlier messages.')
    } finally {
      setLoadingOlderMessages(false)
    }
  }



  const send = useCallback(async () => {
    const content = draft.trim()
    if (!content || busy) return
    setDraft('')
    setBusy(true)
    setError(null)
    const optimisticId = `pending-${Date.now()}`
    setMessages((previous) => [...previous, { id: optimisticId, role: 'USER', content, createdAt: new Date().toISOString() }])
    let receivedDone = false
    const corpusChunks = await retrieveApprovedCorpusChunks(content)
    await api.streamReply(sessionId, content, {
      onToken(text) { setStreaming((previous) => previous + text) },
      onDone(payload) {
        receivedDone = true
        setMessages((previous) => [...previous.filter((message) => message.id !== optimisticId), payload.userMessage, payload.assistantMessage])
        setStreaming('')
        setAllowExternalProcessing(false)
        setBusy(false)
      },
      onError(failure) {
        setDraft(content)
        setAllowExternalProcessing(false)
        setError(failure.message)
        setStreaming('')
        setBusy(false)
        void load()
      },
    }, corpusChunks, allowExternalProcessing)
    if (!receivedDone) setBusy(false)
  }, [allowExternalProcessing, busy, draft, load, sessionId])

  async function updateScene(action: () => Promise<IntimateScenePayload>) {
    if (sceneBusy) return
    setSceneBusy(true)
    setSceneError(null)
    try {
      const result = await action()
      setScene(result)
      if (result.sceneState) setSceneIntensity(result.sceneState.intensity)
    } catch (cause) {
      setSceneError(cause instanceof Error ? cause.message : 'Could not update the scene.')
    } finally {
      setSceneBusy(false)
    }
  }

  function onComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void send()
    }
  }

  return (
    <main className="chat-page">
      <header className="chat-header"><Link className="chat-back-link" href="/" aria-label="Back to sessions">←</Link><div className="chat-header-copy"><span className="chat-header-kicker">YOUR STORY CONTINUES</span><h1>{session?.title ?? 'Conversation'}</h1></div><span className="chat-session-mode">{session?.userCharacterName ? `You as ${session.userCharacterName}` : ''}{session?.userCharacterName && session?.participants?.length ? ' · ' : ''}{session?.participants?.map((person) => person.displayName).join(' · ')}</span></header>
      <section className="intimate-scene-panel" aria-label="Interactive scene controls">
        <div className="intimate-scene-heading"><div><span className="chat-header-kicker">F-11 · INTERACTIVE SCENE</span><strong>Scene controls</strong></div><span className="scene-phase-pill">{scene?.sceneState?.phase ?? 'NOT STARTED'}</span></div>
        {!scene?.sceneState?.intimateModeEnabled ? <div className="scene-setup">
          {scene?.sceneState?.completedAt ? <p className="scene-completed">Previous scene completed. Its transition history is preserved.</p> : null}
          {scene?.transitions?.length ? <ol className="scene-history">{scene.transitions.slice(-5).map((transition) => <li key={transition.id}><span>{transition.action === 'INTENSITY' ? 'Intensity adjusted' : transition.action === 'START' ? 'Scene started' : `${transition.fromPhase ?? '—'} → ${transition.toPhase}`}</span><small>{transition.intensity}/10</small></li>)}</ol> : null}
          <label htmlFor="scene-situation" className="scene-intensity-label">Your scene situation</label>
          <textarea id="scene-situation" className="scene-situation-input" maxLength={2000} rows={2} value={sceneSituation} onChange={(event) => setSceneSituation(event.target.value)} placeholder="Describe the fictional scene setup and what the characters are walking into…" />
          <label className="scene-intensity-label" htmlFor="scene-intensity">Intensity <strong>{sceneIntensity}/10</strong></label>
          <input id="scene-intensity" type="range" min="1" max="10" value={sceneIntensity} onChange={(event) => setSceneIntensity(Number(event.target.value))} />
          <button className="scene-primary" type="button" disabled={sceneBusy || !scene || !sceneSituation.trim()} onClick={() => void updateScene(async () => { const result = await api.startIntimateScene(sessionId, sceneIntensity, sceneSituation.trim()); return result })}>{sceneBusy ? 'Starting…' : 'Start interactive scene'}</button>
        </div> : <div className="scene-active">
          {scene.sceneState?.situation ? <p className="scene-situation-summary">{scene.sceneState.situation}</p> : null}
          <CarnalRouletteStage
            phase={scene.sceneState!.phase}
            intensity={scene.sceneState!.intensity}
            participantNames={session?.participants?.map((person) => person.displayName) ?? []}
            participantCount={session?.participants?.length ?? 0}
            participantProfiles={session?.participants?.map((person) => person.character).filter((character): character is NonNullable<typeof character> => Boolean(character)) ?? []}
            sceneSituation={scene.sceneState?.situation ?? null}
            busy={sceneBusy}
            onApplyIntensity={(nextIntensity) => void updateScene(() => api.setIntimateSceneIntensity(sessionId, nextIntensity))}
            onAdvance={() => void updateScene(() => api.advanceIntimateScene(sessionId))}
            onAftercare={() => void updateScene(() => api.moveIntimateSceneToAftercare(sessionId))}
            onComplete={() => void updateScene(() => api.completeIntimateScene(sessionId))}
            onRuntimeEvent={(eventType, data) => api.recordRuntimeEvent(sessionId, eventType, data)}
          />
          <ol className="scene-history">{(scene.transitions ?? []).slice(-5).map((transition) => <li key={transition.id}><span>{transition.action === 'INTENSITY' ? 'Intensity adjusted' : transition.action === 'START' ? 'Scene started' : String(transition.fromPhase ?? '—') + ' → ' + transition.toPhase}</span><small>{transition.intensity}/10</small></li>)}</ol>
          {scene.sceneState?.completedAt ? <p className="scene-completed">Scene completed. Your timeline is preserved.</p> : null}
        </div>}
        {sceneError ? <p className="chat-error" role="alert">{sceneError}</p> : null}
      </section>
      <div className="chat-scroll-area" ref={transcriptRef}>
        <ol className="chat-transcript" aria-live="polite">
          {hasOlderMessages ? <li className="chat-history-control"><button type="button" className="story-secondary-button" disabled={loadingOlderMessages} onClick={() => void loadOlderMessages()}>{loadingOlderMessages ? 'Loading earlier messages…' : 'Load earlier messages'}</button></li> : null}
          {messages.map((message) => <li className={`chat-message chat-message-${message.role.toLowerCase()}`} key={message.id}><div className="chat-message-author"><span className="chat-avatar">{message.role === 'USER' ? 'Y' : (session?.participants?.[0]?.displayName?.[0] ?? 'N')}</span><span>{message.role === 'USER' ? 'You' : (session?.participants?.[0]?.displayName ?? 'Nibhrito')}</span></div><div className="chat-bubble"><p>{message.content}</p></div></li>)}
          {streaming ? <li className="chat-message chat-message-assistant"><div className="chat-message-author"><span className="chat-avatar">{session?.participants?.[0]?.displayName?.[0] ?? 'N'}</span><span>{session?.participants?.[0]?.displayName ?? 'Nibhrito'}</span></div><div className="chat-bubble"><p>{streaming}</p></div></li> : null}
          {busy && !streaming ? <li className="chat-generating" aria-label="Generating reply"><span className="chat-dots"><i /><i /><i /></span> Writing…</li> : null}
          {!messages.length && !busy ? <li className="chat-empty-state"><span className="chat-empty-mark">✦</span><h2>A page waiting to be written.</h2><p>Send the first message to begin your conversation.</p></li> : null}
        </ol>
      </div>
      {error ? <p className="chat-error chat-send-error" role="alert">{error}</p> : null}
      <footer className="chat-composer-wrap"><label className="chat-external-consent"><input type="checkbox" checked={allowExternalProcessing} disabled={busy} onChange={(event) => setAllowExternalProcessing(event.target.checked)} /><span>Allow this message and relevant conversation context to be sent to a cloud AI provider outside this device. Off by default; configured local providers do not need this.</span></label><form className="chat-composer" onSubmit={(event) => { event.preventDefault(); void send() }}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onComposerKeyDown} rows={1} placeholder="Write the next beat…" aria-label="Message" disabled={busy} /><button type="submit" disabled={busy || !draft.trim()} aria-label="Send message">{busy ? <span className="chat-button-spinner" /> : '↑'}</button></form><p className="chat-composer-hint">ENTER TO SEND · SHIFT + ENTER FOR A NEW LINE</p></footer>
    </main>
  )
}

function SessionPageContent() {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [initialCharacterIds, setInitialCharacterIds] = useState<string[]>([])
  const [initialMode, setInitialMode] = useState<Extract<SessionMode, 'STORY_FIRST' | 'ENSEMBLE_FIRST'> | undefined>(undefined)
  const [queryReady, setQueryReady] = useState(false)

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    setSessionId(params.get('id'))
    setInitialCharacterIds(params.getAll('characterId'))
    const requestedMode = params.get('mode')
    if (requestedMode === 'ENSEMBLE_FIRST') setInitialMode('ENSEMBLE_FIRST')
    else if (requestedMode === 'STORY_FIRST') setInitialMode('STORY_FIRST')
    setQueryReady(true)
  }, [])

  if (!queryReady) return <main className="chat-page"><p className="chat-state">Opening your conversation…</p></main>
  if (sessionId === 'new') return <StoryBuilder initialCharacterIds={initialCharacterIds} initialMode={initialMode} />
  if (sessionId === 'new-cast') return <CreateConversation />
  if (sessionId) return <Conversation sessionId={sessionId} />

  return (
    <main className="chat-page">
      <section className="chat-gate">
        <p className="eyebrow">PRIVATE WORKSPACE</p>
        <h2>Choose a conversation</h2>
        <p>Open a session from your workspace to continue its story.</p>
        <Link className="chat-back-link" href="/">Back to sessions</Link>
      </section>
    </main>
  )
}

export default function SessionPage() {
  return <SessionPageContent />
}
