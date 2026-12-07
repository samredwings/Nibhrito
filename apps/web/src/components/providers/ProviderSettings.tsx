'use client'

import { useCallback, useEffect, useState } from 'react'

type ProviderHealth = {
  status: 'healthy' | 'unavailable'
  latencyMs?: number
  reason?: string
}

type ProviderConfig = {
  id: string
  name: string
  adapter: string
  isDefault: boolean
  isEnabled: boolean
  health: ProviderHealth
}

type ProviderSnapshot = {
  configs: ProviderConfig[]
  active: {
    id: string
    name: string
    source: string
    health: ProviderHealth
  }
}

type ProviderSettingsProps = {
  apiBaseUrl: string
  pin: string
}

export default function ProviderSettings({ apiBaseUrl, pin }: ProviderSettingsProps) {
  const [snapshot, setSnapshot] = useState<ProviderSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const loadProviders = useCallback(async (signal?: AbortSignal) => {
    const response = await fetch(`${apiBaseUrl}/providers`, {
      signal,
      cache: 'no-store',
      headers: pin ? { 'x-local-pin': pin } : {},
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { message?: string }
      throw new Error(body.message ?? `Could not load AI providers (${response.status}).`)
    }
    const payload = await response.json() as { data?: ProviderSnapshot }
    if (!payload.data) throw new Error('The server returned an invalid provider list.')
    setSnapshot(payload.data)
    setError(null)
  }, [apiBaseUrl, pin])

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    void loadProviders(controller.signal)
      .catch((cause) => {
        if (cause instanceof Error && cause.name === 'AbortError') return
        setError(cause instanceof Error ? cause.message : 'Could not load AI providers.')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [loadProviders])

  async function makeDefault(providerId: string) {
    setSavingId(providerId)
    setError(null)
    try {
      const response = await fetch(`${apiBaseUrl}/providers/${encodeURIComponent(providerId)}/default`, {
        method: 'POST',
        cache: 'no-store',
        headers: pin ? { 'x-local-pin': pin } : {},
      })
      if (!response.ok) {
        const body = await response.json().catch(() => ({})) as { message?: string }
        throw new Error(body.message ?? `Could not activate provider (${response.status}).`)
      }
      await loadProviders()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not activate provider.')
    } finally {
      setSavingId(null)
    }
  }

  return (
    <section className="provider-settings" aria-labelledby="provider-settings-heading">
      <div className="provider-settings-heading">
        <div>
          <p className="eyebrow">AI CONNECTION</p>
          <h2 id="provider-settings-heading">Choose your AI provider</h2>
        </div>
        {snapshot ? <span className="provider-active-label">Active: {snapshot.active.name}</span> : null}
      </div>
      <p className="provider-settings-intro">Cloud providers receive the story and chat content you send. OpenRouter uses a key stored only on your Nibhrito API server.</p>
      {loading ? <p className="provider-settings-state">Checking provider connections…</p> : null}
      {error ? <p className="provider-settings-error" role="alert">{error}</p> : null}
      {snapshot ? (
        <ul className="provider-settings-list">
          {snapshot.configs.filter((provider) => provider.isEnabled).map((provider) => {
            const isHealthy = provider.health.status === 'healthy'
            return (
              <li className="provider-settings-item" key={provider.id}>
                <div className="provider-settings-copy">
                  <strong>{provider.name}</strong>
                  <span className={isHealthy ? 'provider-health provider-health-ready' : 'provider-health'}>
                    {isHealthy ? `Ready${provider.health.latencyMs === undefined ? '' : ` · ${provider.health.latencyMs} ms`}` : provider.health.reason ?? 'Unavailable'}
                  </span>
                  {provider.adapter.toUpperCase() === 'OPENROUTER' ? <small>Cloud · managed through your OpenRouter account</small> : <small>{provider.adapter.toUpperCase() === 'OLLAMA' ? 'Local model server' : 'Cloud provider'}</small>}
                </div>
                <button
                  type="button"
                  className={provider.isDefault ? 'provider-select-button provider-select-current' : 'provider-select-button'}
                  disabled={provider.isDefault || !isHealthy || savingId !== null}
                  onClick={() => void makeDefault(provider.id)}
                >
                  {savingId === provider.id ? 'Saving…' : provider.isDefault ? 'Current default' : 'Make default'}
                </button>
              </li>
            )
          })}
        </ul>
      ) : null}
      <p className="provider-settings-note">Your API key is never shown in this screen or sent to the browser. Configure it on the API host using <code>OPENROUTER_API_KEY</code> and set <code>OPENROUTER_MODEL</code>.</p>
    </section>
  )
}
