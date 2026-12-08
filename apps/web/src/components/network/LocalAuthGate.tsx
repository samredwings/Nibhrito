'use client'

import { FormEvent, useCallback, useEffect, useState } from 'react'
import { api, clearLocalPin, setLocalPin } from '../../lib/api'

type GateMode = 'checking' | 'ready' | 'setup' | 'login'

export default function LocalAuthGate({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<GateMode>('checking')
  const [pin, setPin] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const refreshStatus = useCallback(async () => {
    setMode('checking')
    try {
      const status = await api.getLocalAuthStatus()
      setMode(!status.required ? 'ready' : status.configured ? 'login' : 'setup')
      setError(null)
    } catch {
      // Leave connection diagnostics to the existing API connection flow.
      // Protected API routes still enforce PIN verification on the server.
      setMode('ready')
    }
  }, [])

  useEffect(() => {
    void refreshStatus()
    const handleApiConnected = () => {
      // Never send a PIN cached for the previous API server to a new host.
      clearLocalPin()
      void refreshStatus()
    }
    window.addEventListener('nibhrito:api-connected', handleApiConnected)
    return () => window.removeEventListener('nibhrito:api-connected', handleApiConnected)
  }, [refreshStatus])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    if (mode === 'setup' && pin !== confirmation) {
      setError('The PIN entries do not match.')
      return
    }

    setBusy(true)
    setError(null)
    try {
      if (mode === 'setup') await api.setupLocalProfile(pin)
      await api.verifyLocalPin(pin)
      setLocalPin(pin)
      setPin('')
      setConfirmation('')
      setMode('ready')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not verify the local PIN.')
      if (mode === 'setup' && cause && typeof cause === 'object' && 'status' in cause && cause.status === 409) {
        await refreshStatus()
      }
    } finally {
      setBusy(false)
    }
  }

  if (mode === 'ready') return <>{children}</>
  if (mode === 'checking') {
    return <main className="local-auth-gate"><section className="local-auth-card" aria-live="polite"><p className="eyebrow">PRIVATE WORKSPACE</p><h1>Checking local access…</h1><p>Connecting to your Nibhrito server.</p></section></main>
  }

  return (
    <main className="local-auth-gate">
      <section className="local-auth-card" aria-labelledby="local-auth-heading">
        <p className="eyebrow">PRIVATE · LOCAL-FIRST</p>
        <h1 id="local-auth-heading">{mode === 'setup' ? 'Protect this workspace' : 'Welcome back'}</h1>
        <p>{mode === 'setup'
          ? 'Create a local PIN. It protects access to your Nibhrito server on this network.'
          : 'Enter your local PIN to unlock your Nibhrito workspace.'}</p>
        <form onSubmit={submit} className="local-auth-form">
          <label htmlFor="local-pin">{mode === 'setup' ? 'Create PIN' : 'Local PIN'}</label>
          <input
            id="local-pin"
            type="password"
            value={pin}
            onChange={(event) => setPin(event.target.value)}
            minLength={4}
            maxLength={64}
            autoComplete={mode === 'setup' ? 'new-password' : 'current-password'}
            required
            autoFocus
          />
          {mode === 'setup' ? <>
            <label htmlFor="local-pin-confirm">Confirm PIN</label>
            <input
              id="local-pin-confirm"
              type="password"
              value={confirmation}
              onChange={(event) => setConfirmation(event.target.value)}
              minLength={4}
              maxLength={64}
              autoComplete="new-password"
              required
            />
          </> : null}
          {error ? <p className="local-auth-error" role="alert">{error}</p> : null}
          <button type="submit" disabled={busy || pin.length < 4 || (mode === 'setup' && confirmation.length < 4)}>
            {busy ? 'Verifying…' : mode === 'setup' ? 'Create PIN and continue' : 'Unlock workspace'}
          </button>
        </form>
        <p className="local-auth-note">Your PIN stays in this browser session’s memory and is cleared when the page is reloaded.</p>
      </section>
    </main>
  )
}
