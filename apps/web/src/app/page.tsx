'use client'

import { useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import ApiConnectionForm from '../components/network/ApiConnectionForm'
import ProviderSettings from '../components/providers/ProviderSettings'
import { getApiBaseUrl, isApiConnectionError } from '../lib/api-config'

type Session = {
  id: string
  title: string
  mode: string
  status: string
  language: string
  participants?: Array<{ id: string; displayName: string }>
}

export default function HomePage() {
  // Static export runs outside the native bridge; detect Capacitor after hydration.
  const [isNativeApp, setIsNativeApp] = useState(false)
  useEffect(() => { setIsNativeApp(Capacitor.isNativePlatform()) }, [])
  // Capacitor's Android asset server needs the exported HTML file path.
  const corpusHref = isNativeApp ? '/corpus/index.html' : '/corpus/'
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pin, setPin] = useState('')
  const [connectionRequired, setConnectionRequired] = useState(false)
  const [connectionRetry, setConnectionRetry] = useState(0)
  const [accessGranted, setAccessGranted] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)

    async function loadSessions() {
      try {
        const response = await fetch(`${getApiBaseUrl()}/sessions`, {
          signal: controller.signal,
          cache: 'no-store',
          headers: pin ? { 'x-local-pin': pin } : {},
        })
        if (response.status === 401) throw new Error('Enter your local PIN to access Nibhrito.')
        if (!response.ok) throw new Error(`API returned ${response.status}`)
        const payload = await response.json() as { data?: Session[] }
        setSessions(payload.data ?? [])
        setAccessGranted(true)
        setError(null)
        setConnectionRequired(false)
      } catch (cause) {
        if (cause instanceof Error && cause.name === 'AbortError') return
        if (cause instanceof Error && cause.message.startsWith('Enter your local PIN')) setAccessGranted(false)
        if (isApiConnectionError(cause)) {
          setConnectionRequired(true)
          setError('Could not reach the Nibhrito API server.')
        } else {
          setError(cause instanceof Error ? cause.message : 'Could not load sessions.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void loadSessions()
    return () => controller.abort()
  }, [pin, connectionRetry])

  return (
    <main className="shell">
      <header className="topbar"><a className="brand" href="/">Nibhrito</a><nav className="workspace-nav" aria-label="Workspace"><a className="character-create-link" href="/characters/">Character library</a><a className="character-create-link" href={corpusHref}>Bengali Corpus</a><a className="character-create-link" href="/characters/new/">＋ Create character</a><span className="local-label">Private · local-first</span></nav></header>
      <section className="hero">
        <p className="eyebrow">YOUR STORIES, CONTINUED</p>
        <h1>Every story has a place to return to.</h1>
        <p className="intro">Your sessions and their continuity, collected in one private workspace.</p>
      </section>
      {connectionRequired ? <ApiConnectionForm onConnected={() => setConnectionRetry((value) => value + 1)} /> : null}
      {error?.startsWith('Enter your local PIN') ? (
        <form className="pin-form" onSubmit={(event) => event.preventDefault()}>
          <label htmlFor="local-pin">Local PIN</label>
          <input id="local-pin" type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={(event) => setPin(event.target.value)} />
          <p>Enter the PIN configured on your Nibhrito API host.</p>
        </form>
      ) : null}
      {accessGranted ? <ProviderSettings apiBaseUrl={getApiBaseUrl()} pin={pin} /> : null}
      <section className="sessions" aria-labelledby="sessions-heading">
        <div className="section-heading">
          <div><p className="eyebrow">WORKSPACE</p><h2 id="sessions-heading">Recent sessions</h2></div>
          <div className="home-actions">
            <span className="count">{sessions.length}</span>
<a className="session-open" href="/characters/">Character library</a><a className="session-open" href={corpusHref}>Bengali Corpus</a><a className="session-open" href="/characters/new/">＋ New character</a>
            <a className="session-open" href="/sessions/view/index.html?id=new">＋ New story</a>
          </div>
        </div>
        {loading ? <p className="state">Loading sessions…</p> : null}
        {!loading && error && !connectionRequired ? <p className="state error" role="alert">{error}</p> : null}
        {!loading && !error && sessions.length === 0 ? <div className="empty"><h3>No sessions yet</h3><p>Create a character or start a story with your saved cast.</p></div> : null}
        <ul className="session-list">
          {sessions.map((session) => (
            <li className="session-card" key={session.id}>
              <div><h3>{session.title}</h3><p>{session.mode} · {session.language}</p><p>{session.participants?.map((person) => person.displayName).join(', ')}</p></div>
              <span className="session-card-actions"><span className="status">{session.status}</span><a className="session-open" href={`/sessions/view/index.html?id=${encodeURIComponent(session.id)}`}>Open session <span aria-hidden="true">→</span></a></span>
            </li>
          ))}
        </ul>
      </section>
      <footer>Continuity belongs to you.</footer>
    </main>
  )
}
