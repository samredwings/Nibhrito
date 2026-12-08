'use client'

import { FormEvent, useState } from 'react'
import { getSavedApiBaseUrl, saveApiBaseUrl, verifyApiBaseUrl } from '../../lib/api-config'

type ApiConnectionFormProps = {
  message?: string
  onConnected: () => void
}

export default function ApiConnectionForm({ message, onConnected }: ApiConnectionFormProps) {
  const [serverUrl, setServerUrl] = useState(() => getSavedApiBaseUrl())
  const [validationError, setValidationError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (checking) return
    setChecking(true)
    try {
      const normalized = await verifyApiBaseUrl(serverUrl)
      saveApiBaseUrl(normalized)
      setServerUrl(normalized)
      window.dispatchEvent(new Event('nibhrito:api-connected'))
      setValidationError(null)
      onConnected()
    } catch (cause) {
      setValidationError(cause instanceof Error ? cause.message : 'Could not verify this server address.')
    } finally {
      setChecking(false)
    }
  }

  return (
    <section className="api-connection" aria-labelledby="api-connection-heading">
      <p className="eyebrow">SERVER CONNECTION</p>
      <h2 id="api-connection-heading">Connect to your Nibhrito server</h2>
      <p>{message ?? 'The app cannot reach its API yet. Enter the address of the computer running Nibhrito API.'}</p>
      <form onSubmit={submit}>
        <label htmlFor="api-server-url">API base URL</label>
        <input
          id="api-server-url"
          disabled={checking}
          type="url"
          inputMode="url"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="http://192.168.1.20:3001/api"
          value={serverUrl}
          onChange={(event) => setServerUrl(event.target.value)}
          required
        />
        {validationError ? <p className="api-connection-error" role="alert">{validationError}</p> : null}
        <button type="submit" disabled={checking}>{checking ? 'Checking server…' : 'Verify and save server'}</button>
      </form>
      <p className="api-connection-help">
        Use your computer’s LAN IP address and port 3001, ending in <code>/api</code>. Keep the phone and computer on the same Wi-Fi. For the Android emulator, use <code>http://10.0.2.2:3001/api</code>.
      </p>
    </section>
  )
}
