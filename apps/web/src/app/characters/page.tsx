'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { api, setPin, type CharacterSummary, type SessionMode } from '../../lib/api'
import { isApiConnectionError } from '../../lib/api-config'
import ApiConnectionForm from '../../components/network/ApiConnectionForm'
import { getPrivateLibraryCharacters } from '../../features/character/character-library'

export default function CharacterLibraryPage() {
  const [characters, setCharacters] = useState<CharacterSummary[]>([])
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [launchMode, setLaunchMode] = useState<SessionMode>('CHARACTER_FIRST')
  const [launchBusy, setLaunchBusy] = useState(false)
  const [pin, setPinValue] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [connectionRequired, setConnectionRequired] = useState(false)
  const [retry, setRetry] = useState(0)

  const loadCharacters = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setPin(pin.trim())
      setCharacters(getPrivateLibraryCharacters(await api.listCharacters()))
      setConnectionRequired(false)
    } catch (cause) {
      if (isApiConnectionError(cause)) setConnectionRequired(true)
      setError(cause instanceof Error ? cause.message : 'Could not load your character library.')
    } finally {
      setLoading(false)
    }
  }, [pin])

  useEffect(() => { void loadCharacters() }, [loadCharacters, retry])

  const selectedCharacters = useMemo(() => selectedIds.map((id) => characters.find((character) => character.id === id)).filter((character): character is CharacterSummary => Boolean(character)), [characters, selectedIds])

  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase()
    if (!needle) return characters
    return characters.filter((character) => [character.name, character.title, character.description, character.personality, ...(character.tags ?? [])]
      .some((value) => value?.toLocaleLowerCase().includes(needle)))
  }, [characters, query])

  async function deleteCharacter(character: CharacterSummary) {
    if (!window.confirm(`Delete ${character.name}? This cannot be undone.`)) return
    setBusyId(character.id)
    try {
      await api.deleteCharacter(character.id)
      setCharacters((items) => items.filter((item) => item.id !== character.id))
      setSelectedIds((items) => items.filter((id) => id !== character.id))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this character.')
    } finally {
      setBusyId(null)
    }
  }

  function toggleSelected(id: string) {
    setSelectedIds((current) => {
      if (current.includes(id)) return current.filter((value) => value !== id)
      if (current.length >= 4) {
        setError('Choose up to four saved characters. You are included as the default user.')
        return current
      }
      setError(null)
      return [...current, id]
    })
  }

  async function launchSelected() {
    if (!selectedCharacters.length || launchBusy) return
    setError(null)
    setPin(pin.trim())
    if (launchMode !== 'CHARACTER_FIRST') {
      const params = new URLSearchParams({ id: 'new', mode: launchMode })
      selectedCharacters.forEach((character) => params.append('characterId', character.id))
      router.push(`/sessions/view/index.html?${params.toString()}`)
      return
    }

    setLaunchBusy(true)
    try {
      const names = selectedCharacters.map((character) => character.name)
      const session = await api.createSession({
        title: `A story with ${names.join(' and ')}`.slice(0, 300),
        mode: 'CHARACTER_FIRST',
        language: 'en',
        characterIds: selectedCharacters.map((character) => character.id),
      })
      router.push(`/sessions/view/index.html?id=${encodeURIComponent(session.id)}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start this roleplay.')
    } finally {
      setLaunchBusy(false)
    }
  }

  return (
    <main className="shell character-library-shell">
      <header className="topbar"><Link className="brand" href="/">Nibhrito</Link><nav className="workspace-nav"><span className="local-label">PRIVATE CHARACTER LIBRARY</span><Link className="character-create-link" href="/characters/new/">＋ Create character</Link></nav></header>
      <section className="character-library-hero">
        <p className="eyebrow">YOUR CAST, ALWAYS WITH YOU</p>
        <h1>Character library</h1>
        <p className="intro">Your saved characters, their identities and their stories. Ready whenever you are.</p>
        <div className="character-library-toolbar">
          <label className="character-search"><span className="sr-only">Search characters</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, role, personality or tag…" /></label>
          <span className="character-library-count">{filtered.length} / {characters.length} characters</span>
        </div>
      </section>
      {connectionRequired ? <ApiConnectionForm message="Connect to your Nibhrito API to open your private character library." onConnected={() => setRetry((value) => value + 1)} /> : null}
      <form className="pin-form character-library-pin" onSubmit={(event) => { event.preventDefault(); void loadCharacters() }}><label htmlFor="library-pin">Local workspace PIN</label><input id="library-pin" type="password" inputMode="numeric" autoComplete="current-password" value={pin} onChange={(event) => setPinValue(event.target.value)} placeholder="Enter your PIN" required/><button className="character-submit" type="submit">Unlock library →</button></form>
      {error && !connectionRequired && !/pin|unauthorized/i.test(error) ? <p className="character-error" role="alert">{error}</p> : null}
      {loading ? <p className="state">Loading your characters…</p> : null}
      {!loading && characters.length === 0 && !error ? <section className="character-library-empty"><span aria-hidden="true">✦</span><h2>Your cast starts here.</h2><p>Create your first character once. They will be ready for every story after that.</p><Link className="character-submit" href="/characters/new/">Create your first character →</Link></section> : null}
      {!loading && characters.length > 0 && filtered.length === 0 ? <p className="state">No characters match “{query}”. Try another search.</p> : null}
      <section className="character-library-grid" aria-label="Saved characters">
        {filtered.map((character) => (
          <article className="character-library-card" key={character.id}>
            <div className="character-library-art">
              {character.visualProfile?.portraitUrl ? <Image src={character.visualProfile.portraitUrl} alt={`${character.name} portrait`} fill unoptimized sizes="(max-width: 700px) 100vw, 320px" /> : <span aria-hidden="true">✦</span>}
              <span className="character-library-age">{character.age ? `${character.age}+` : 'CHARACTER'}</span>
              <label className="character-library-select"><input type="checkbox" checked={selectedIds.includes(character.id)} disabled={!selectedIds.includes(character.id) && selectedIds.length >= 4} onChange={() => toggleSelected(character.id)} aria-label={`Select ${character.name} for a story`} /> Select</label>
            </div>
            <div className="character-library-copy">
              <p className="eyebrow">{character.title || character.species || 'YOUR CHARACTER'}</p>
              <h2>{character.name}</h2>
              <p className="character-library-description">{character.description || character.personality || 'A character in your private collection.'}</p>
              {character.tags?.length ? <div className="character-chip-row">{character.tags.slice(0, 4).map((tag) => <span className="character-chip" key={tag}>{tag}</span>)}</div> : null}
              <div className="character-library-actions"><Link href={`/characters/edit/?id=${encodeURIComponent(character.id)}`} className="character-library-edit">Edit profile</Link><button type="button" className="character-library-delete" disabled={busyId === character.id} onClick={() => void deleteCharacter(character)}>{busyId === character.id ? 'Deleting…' : 'Delete'}</button></div>
            </div>
          </article>
        ))}
      </section>
      {selectedCharacters.length ? <section className="character-launch-panel" aria-label="Launch a story with selected characters">
        <div><p className="eyebrow">YOUR SELECTED CAST · {selectedCharacters.length}</p><h2>{selectedCharacters.map((character) => character.name).join(' · ')}</h2><p>{selectedCharacters.map((character) => character.personality || character.description || character.title || 'Saved character').join(' / ')}</p></div>
        <label className="character-launch-mode">Start mode<select value={launchMode} onChange={(event) => setLaunchMode(event.target.value as SessionMode)}><option value="CHARACTER_FIRST">Character first · start roleplay</option><option value="STORY_FIRST">Story first · create an opening</option><option value="ENSEMBLE_FIRST">Ensemble first · build a group story</option></select></label>
        <button className="character-submit" type="button" onClick={() => void launchSelected()} disabled={launchBusy}>{launchBusy ? 'Starting…' : launchMode === 'CHARACTER_FIRST' ? 'Start roleplay →' : 'Continue to story setup →'}</button>
      </section> : null}
      <footer>Private by design. Your cast belongs to you.</footer>
    </main>
  )
}
