'use client'

import { FormEvent, KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { api, setPin, type ChatMessage, type SessionSummary, type IntimateScenePayload } from '../../../lib/api'
import { getApiBaseUrl, isApiConnectionError } from '../../../lib/api-config'
import ApiConnectionForm from '../../../components/network/ApiConnectionForm'

function CreateConversation() {
  const router = useRouter()
  const [pin, setPinValue] = useState('')
  const [name, setName] = useState('')
  const [age, setAge] = useState('18')
  const [personality, setPersonality] = useState('')
  const [title, setTitle] = useState('A new story')
  const [language, setLanguage] = useState('en')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [connectionRequired, setConnectionRequired] = useState(false)

  useEffect(() => {
    try { getApiBaseUrl() } catch { setConnectionRequired(true) }
  }, [])

  async function createConversation() {
    if (!pin || !name.trim() || busy) return
    setBusy(true)
    setError(null)
    setPin(pin)
    try {
      const character = await api.createCharacter({ name: name.trim(), age: Number(age), personality: personality.trim() || undefined, language })
      const session = await api.createSession({ title: title.trim() || `A story with ${character.name}`, mode: 'CHARACTER_FIRST', language, characterIds: [character.id] })
      router.push(`/sessions/view/index.html?id=${encodeURIComponent(session.id)}`)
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

  return (
    <main className="shell">
      <header className="topbar"><Link className="brand" href="/">Nibhrito</Link><span className="local-label">PRIVATE · LOCAL-FIRST</span></header>
      <section className="create-panel">
        <p className="eyebrow">BEGIN A NEW STORY</p>
        <h1>Who will join you?</h1>
        <p className="intro">Create your first character and give this conversation a place to begin.</p>
        {connectionRequired ? <ApiConnectionForm message="The app needs a reachable API server before it can create a conversation. Enter your computer’s LAN address, or use HTTPS for a hosted server." onConnected={() => { setConnectionRequired(false); void createConversation() }} /> : null}
        <form className="create-form" onSubmit={create}>
          <label htmlFor="pin">Local PIN</label>
          <input id="pin" type="password" autoComplete="current-password" value={pin} onChange={(event) => setPinValue(event.target.value)} required />
          <label htmlFor="character-name">Character name</label>
          <input id="character-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={200} required placeholder="e.g. Mira" />
          <label htmlFor="character-age">Character age <span>(18+)</span></label>
          <input id="character-age" type="number" min={18} max={150} step={1} value={age} onChange={(event) => setAge(event.target.value)} required />
          <label htmlFor="personality">Personality <span>(optional)</span></label>
          <textarea id="personality" value={personality} onChange={(event) => setPersonality(event.target.value)} rows={3} placeholder="A few words about who they are…" />
          <label htmlFor="session-title">Conversation title</label>
          <input id="session-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={300} required />
          <label htmlFor="language">Language</label>
          <select id="language" value={language} onChange={(event) => setLanguage(event.target.value)}><option value="en">English</option><option value="bn">বাংলা</option></select>
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <button className="primary-button" type="submit" disabled={busy || !pin || !name.trim() || !age || Number(age) < 18 || Number(age) > 150}>{busy ? 'Creating…' : 'Create conversation'}</button>
        </form>
      </section>
    </main>
  )
}

function Conversation({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<SessionSummary | null>(null)
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [streaming, setStreaming] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pin, setPinValue] = useState('')
  const [needsPin, setNeedsPin] = useState(false)
  const [scene, setScene] = useState<IntimateScenePayload | null>(null)
  const [sceneIntensity, setSceneIntensity] = useState(5)
  const [sceneConsent, setSceneConsent] = useState(false)
  const [sceneSituation, setSceneSituation] = useState('')
  const [sceneBusy, setSceneBusy] = useState(false)
  const [sceneError, setSceneError] = useState<string | null>(null)
  const transcriptRef = useRef<HTMLDivElement>(null)

  const load = useCallback(async () => {
    try {
      const detail = await api.getSession(sessionId)
      setSession(detail)
      setMessages(detail.messages ?? [])
      const sceneDetail = await api.getIntimateScene(sessionId)
      setScene(sceneDetail)
      if (sceneDetail.sceneState) setSceneIntensity(sceneDetail.sceneState.intensity)
      setError(null)
      setNeedsPin(false)
    } catch (cause) {
      if (cause instanceof Error && 'status' in cause && (cause as { status: number }).status === 401) setNeedsPin(true)
      else setError(cause instanceof Error ? cause.message : 'Could not load this conversation.')
    }
  }, [sessionId])

  useEffect(() => { void load() }, [load])
  useEffect(() => { transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: 'smooth' }) }, [messages, streaming])

  async function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPin(pin)
    await load()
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
    await api.streamReply(sessionId, content, {
      onToken(text) { setStreaming((previous) => previous + text) },
      onDone(payload) {
        receivedDone = true
        setMessages((previous) => [...previous.filter((message) => message.id !== optimisticId), payload.userMessage, payload.assistantMessage])
        setStreaming('')
        setBusy(false)
      },
      onError(failure) {
        setError(failure.message)
        setStreaming('')
        setBusy(false)
        void load()
      },
    })
    if (!receivedDone) setBusy(false)
  }, [busy, draft, load, sessionId])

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

  if (needsPin) return <main className="chat-page"><section className="chat-gate"><p className="eyebrow">PRIVATE WORKSPACE</p><h2>Enter your local PIN</h2><p>Your PIN stays in this browser tab and is sent only to your local API.</p><form className="chat-pin-form" onSubmit={unlock}><input type="password" autoComplete="current-password" value={pin} onChange={(event) => setPinValue(event.target.value)} aria-label="Local PIN" required /><button type="submit">Continue</button></form>{error ? <p className="chat-error" role="alert">{error}</p> : null}</section></main>

  return (
    <main className="chat-page">
      <header className="chat-header"><Link className="chat-back-link" href="/" aria-label="Back to sessions">←</Link><div className="chat-header-copy"><span className="chat-header-kicker">YOUR STORY CONTINUES</span><h1>{session?.title ?? 'Conversation'}</h1></div><span className="chat-session-mode">{session?.participants?.map((person) => person.displayName).join(' · ')}</span></header>
      <section className="intimate-scene-panel" aria-label="Interactive scene controls">
        <div className="intimate-scene-heading"><div><span className="chat-header-kicker">F-11 · INTERACTIVE SCENE</span><strong>Scene controls</strong></div><span className="scene-phase-pill">{scene?.sceneState?.phase ?? 'NOT STARTED'}</span></div>
        {!scene?.sceneState?.intimateModeEnabled ? <div className="scene-setup">
          {scene?.adultCastEligible === false ? <p className="scene-warning">This mode is available only when every character profile specifies an age of 18 or older.</p> : null}
          {scene?.sceneState?.completedAt ? <p className="scene-completed">Previous scene completed. Its transition history is preserved.</p> : null}
          {scene?.transitions?.length ? <ol className="scene-history">{scene.transitions.slice(-5).map((transition) => <li key={transition.id}><span>{transition.action === 'INTENSITY' ? 'Intensity adjusted' : transition.action === 'START' ? 'Scene started' : `${transition.fromPhase ?? '—'} → ${transition.toPhase}`}</span><small>{transition.intensity}/10</small></li>)}</ol> : null}
          <label htmlFor="scene-situation" className="scene-intensity-label">Your scene situation</label>
          <textarea id="scene-situation" className="scene-situation-input" maxLength={2000} rows={2} value={sceneSituation} onChange={(event) => setSceneSituation(event.target.value)} placeholder="Describe the fictional scene setup and what the characters are walking into…" />
          <label className="scene-intensity-label" htmlFor="scene-intensity">Intensity <strong>{sceneIntensity}/10</strong></label>
          <input id="scene-intensity" type="range" min="1" max="10" value={sceneIntensity} onChange={(event) => setSceneIntensity(Number(event.target.value))} />
          <label className="scene-consent"><input type="checkbox" checked={sceneConsent} onChange={(event) => setSceneConsent(event.target.checked)} /> I confirm this is a consensual fictional scene with adult characters only.</label>
          <button className="scene-primary" type="button" disabled={sceneBusy || !scene || !sceneConsent || !sceneSituation.trim() || scene?.adultCastEligible === false} onClick={() => void updateScene(async () => { const result = await api.startIntimateScene(sessionId, sceneIntensity, sceneSituation.trim()); setSceneConsent(false); return result })}>{sceneBusy ? 'Starting…' : 'Start interactive scene'}</button>
        </div> : <div className="scene-active">
          <label className="scene-intensity-label" htmlFor="scene-active-intensity">Intensity <strong>{sceneIntensity}/10</strong></label>
          <input id="scene-active-intensity" type="range" min="1" max="10" value={sceneIntensity} disabled={sceneBusy} onChange={(event) => setSceneIntensity(Number(event.target.value))} />
          <button className="scene-secondary" type="button" disabled={sceneBusy || sceneIntensity === scene.sceneState?.intensity} onClick={() => void updateScene(() => api.setIntimateSceneIntensity(sessionId, sceneIntensity))}>Apply intensity</button>
          {scene.sceneState?.situation ? <p className="scene-situation-summary">{scene.sceneState.situation}</p> : null}
          <div className="scene-actions">
            {scene.sceneState?.phase === 'AFTERCARE' ? <button className="scene-primary" type="button" disabled={sceneBusy} onClick={() => void updateScene(() => api.completeIntimateScene(sessionId))}>Finish scene</button> : <>
              <button className="scene-primary" type="button" disabled={sceneBusy} onClick={() => void updateScene(() => api.advanceIntimateScene(sessionId))}>Advance phase</button>
              <button className="scene-secondary" type="button" disabled={sceneBusy} onClick={() => void updateScene(() => api.moveIntimateSceneToAftercare(sessionId))}>Go to aftercare</button>
            </>}
          </div>
          <ol className="scene-history">{(scene.transitions ?? []).slice(-5).map((transition) => <li key={transition.id}><span>{transition.action === 'INTENSITY' ? 'Intensity adjusted' : transition.action === 'START' ? 'Scene started' : `${transition.fromPhase ?? '—'} → ${transition.toPhase}`}</span><small>{transition.intensity}/10</small></li>)}</ol>
          {scene.sceneState?.completedAt ? <p className="scene-completed">Scene completed. Your timeline is preserved.</p> : null}
        </div>}
        {sceneError ? <p className="chat-error" role="alert">{sceneError}</p> : null}
      </section>
      <div className="chat-scroll-area" ref={transcriptRef}>
        <ol className="chat-transcript" aria-live="polite">
          {messages.map((message) => <li className={`chat-message chat-message-${message.role.toLowerCase()}`} key={message.id}><div className="chat-message-author"><span className="chat-avatar">{message.role === 'USER' ? 'Y' : (session?.participants?.[0]?.displayName?.[0] ?? 'N')}</span><span>{message.role === 'USER' ? 'You' : (session?.participants?.[0]?.displayName ?? 'Nibhrito')}</span></div><div className="chat-bubble"><p>{message.content}</p></div></li>)}
          {streaming ? <li className="chat-message chat-message-assistant"><div className="chat-message-author"><span className="chat-avatar">{session?.participants?.[0]?.displayName?.[0] ?? 'N'}</span><span>{session?.participants?.[0]?.displayName ?? 'Nibhrito'}</span></div><div className="chat-bubble"><p>{streaming}</p></div></li> : null}
          {busy && !streaming ? <li className="chat-generating" aria-label="Generating reply"><span className="chat-dots"><i /><i /><i /></span> Writing…</li> : null}
          {!messages.length && !busy ? <li className="chat-empty-state"><span className="chat-empty-mark">✦</span><h2>A page waiting to be written.</h2><p>Send the first message to begin your conversation.</p></li> : null}
        </ol>
      </div>
      {error ? <p className="chat-error chat-send-error" role="alert">{error}</p> : null}
      <footer className="chat-composer-wrap"><form className="chat-composer" onSubmit={(event) => { event.preventDefault(); void send() }}><textarea value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={onComposerKeyDown} rows={1} placeholder="Write the next beat…" aria-label="Message" disabled={busy} /><button type="submit" disabled={busy || !draft.trim()} aria-label="Send message">{busy ? <span className="chat-button-spinner" /> : '↑'}</button></form><p className="chat-composer-hint">ENTER TO SEND · SHIFT + ENTER FOR A NEW LINE</p></footer>
    </main>
  )
}

function SessionPageContent() {
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [queryReady, setQueryReady] = useState(false)

  useEffect(() => {
    setSessionId(new URLSearchParams(window.location.search).get('id'))
    setQueryReady(true)
  }, [])

  if (!queryReady) return <main className="chat-page"><p className="chat-state">Opening your conversation…</p></main>
  if (sessionId === 'new') return <CreateConversation />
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
