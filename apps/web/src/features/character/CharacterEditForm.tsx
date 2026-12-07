'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useEffect, useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { api, setPin, type CharacterSummary } from '../../lib/api'
import { preparePortraitImage } from './character-portrait'

export function CharacterEditForm({ characterId }: { characterId: string }) {
  const router = useRouter()
  const [character, setCharacter] = useState<CharacterSummary | null>(null)
  const [pin, setPinValue] = useState('')
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [species, setSpecies] = useState('')
  const [occupation, setOccupation] = useState('')
  const [appearance, setAppearance] = useState('')
  const [personality, setPersonality] = useState('')
  const [backstory, setBackstory] = useState('')
  const [scenario, setScenario] = useState('')
  const [greeting, setGreeting] = useState('')
  const [exampleDialogue, setExampleDialogue] = useState('')
  const [keyMemories, setKeyMemories] = useState('')
  const [tags, setTags] = useState('')
  const [portraitUrl, setPortraitUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api.getCharacter(characterId).then((item) => {
      if (!active) return
      setCharacter(item); setName(item.name); setTitle(item.title ?? ''); setDescription(item.description ?? '')
      setAge(String(item.age ?? '')); setGender(item.gender ?? ''); setSpecies(item.species ?? '')
      setOccupation(item.occupation ?? ''); setAppearance(item.appearance ?? ''); setPersonality(item.personality ?? '')
      setBackstory(item.backstory ?? ''); setScenario(item.scenario ?? ''); setGreeting(item.greeting ?? '')
      setExampleDialogue(item.exampleDialogue ?? ''); setKeyMemories(item.keyMemories ?? '')
      setTags(item.tags?.join(', ') ?? ''); setPortraitUrl(item.visualProfile?.portraitUrl ?? '')
    }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Could not load this character.'))
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [characterId])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(null)
    if (!pin.trim()) { setError('Enter your local workspace PIN.'); return }
    if (!Number.isInteger(Number(age)) || Number(age) < 18 || Number(age) > 150) { setError('Character age must be 18 or older.'); return }
    const parsedTags = [...new Set(tags.split(/[\n,]+/).map((tag) => tag.trim().replace(/^#+/, '')).filter(Boolean))]
    if (parsedTags.length > 12 || parsedTags.some((tag) => tag.length > 40)) { setError('Use up to 12 tags, each no longer than 40 characters.'); return }
    setBusy(true); setPin(pin.trim())
    try {
      await api.updateCharacter(characterId, {
        name: name.trim(), title: title.trim() || null, description: description.trim() || null,
        age: Number(age), gender: gender.trim() || null, species: species.trim() || null,
        occupation: occupation.trim() || null, appearance: appearance.trim() || null,
        personality: personality.trim() || null, backstory: backstory.trim() || null,
        scenario: scenario.trim() || null, greeting: greeting.trim() || null,
        exampleDialogue: exampleDialogue.trim() || null, keyMemories: keyMemories.trim() || null,
        tags: parsedTags, portraitUrl: portraitUrl || null,
      })
      router.push('/characters/')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save changes.') }
    finally { setBusy(false) }
  }

  async function upload(file?: File) {
    if (!file) return
    try { setPortraitUrl(await preparePortraitImage(file)); setError(null) }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not prepare portrait.') }
  }

  if (loading) return <main className="shell"><p className="state">Loading character…</p></main>
  if (!character) return <main className="shell"><p className="character-error" role="alert">{error || 'Character not found.'}</p><Link href="/characters/">Back to library</Link></main>

  return <main className="shell character-shell"><header className="topbar"><Link className="brand" href="/">Nibhrito</Link><Link className="character-back-link" href="/characters/">← Character library</Link></header>
    <section className="character-hero"><p className="eyebrow">CHARACTER STUDIO · EDIT PROFILE</p><h1>Refine {character.name}.</h1><p className="intro">Update the details that shape this character. Existing roleplay preferences and instructions are preserved.</p></section>
    <form className="character-form" onSubmit={(event) => void save(event)}>
      <section className="character-card"><div className="character-section-heading"><div><span className="character-step">01</span><div><h2>Identity & portrait</h2><p>Keep the character’s core details current.</p></div></div></div>
        <div className="character-grid">
          <label className="character-field"><span>Name</span><input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200}/></label>
          <label className="character-field"><span>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120}/></label>
          <label className="character-field"><span>Age · 18+ only</span><input type="number" min={18} max={150} value={age} onChange={(e) => setAge(e.target.value)} required/></label>
          <label className="character-field"><span>Gender / identity</span><input value={gender} onChange={(e) => setGender(e.target.value)} maxLength={50}/></label>
          <label className="character-field"><span>Species</span><input value={species} onChange={(e) => setSpecies(e.target.value)} maxLength={80}/></label>
          <label className="character-field"><span>Occupation</span><input value={occupation} onChange={(e) => setOccupation(e.target.value)} maxLength={120}/></label>
          <label className="character-field character-field-wide"><span>Short description</span><textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={1000}/></label>
          <label className="character-field character-field-wide"><span>Portrait URL or upload</span><input value={portraitUrl.startsWith('data:') ? 'Uploaded portrait' : portraitUrl} onChange={(e) => setPortraitUrl(e.target.value)} placeholder="https://…"/><input className="character-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => void upload(e.target.files?.[0])}/></label>
          {portraitUrl ? <div className="character-portrait-preview"><Image src={portraitUrl} alt={`${name} portrait`} width={180} height={180} unoptimized/><button type="button" className="character-remove-portrait" onClick={() => setPortraitUrl('')}>Remove portrait</button></div> : null}
          <label className="character-field"><span>Tags</span><input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="mystery, slow-burn"/></label>
        </div>
      </section>
      <section className="character-card"><div className="character-section-heading"><div><span className="character-step">02</span><div><h2>Personality & history</h2><p>Preserve the traits and details that make this character distinct.</p></div></div></div>
        <div className="character-grid">
          <label className="character-field character-field-wide"><span>Personality</span><textarea value={personality} onChange={(e) => setPersonality(e.target.value)} rows={3}/></label>
          <label className="character-field character-field-wide"><span>Physical appearance</span><textarea value={appearance} onChange={(e) => setAppearance(e.target.value)} rows={3}/></label>
          <label className="character-field character-field-wide"><span>Backstory</span><textarea value={backstory} onChange={(e) => setBackstory(e.target.value)} rows={4}/></label>
          <label className="character-field character-field-wide"><span>Key memories</span><textarea value={keyMemories} onChange={(e) => setKeyMemories(e.target.value)} rows={3}/></label>
        </div>
      </section>
      <section className="character-card"><div className="character-section-heading"><div><span className="character-step">03</span><div><h2>Scenario & dialogue</h2><p>Control how this character enters a scene and speaks.</p></div></div></div>
        <div className="character-grid">
          <label className="character-field character-field-wide"><span>Scenario</span><textarea value={scenario} onChange={(e) => setScenario(e.target.value)} rows={4}/></label>
          <label className="character-field character-field-wide"><span>Opening greeting</span><textarea value={greeting} onChange={(e) => setGreeting(e.target.value)} rows={4}/></label>
          <label className="character-field character-field-wide"><span>Example dialogue</span><textarea value={exampleDialogue} onChange={(e) => setExampleDialogue(e.target.value)} rows={5}/></label>
        </div>
      </section>
      <section className="character-card character-final-card"><label className="character-field"><span>Local workspace PIN</span><input type="password" value={pin} onChange={(e) => setPinValue(e.target.value)} required autoComplete="current-password"/></label>
        {error ? <p className="character-error" role="alert">{error}</p> : null}<button className="character-submit" type="submit" disabled={busy}>{busy ? 'Saving changes…' : 'Save changes →'}</button>
      </section>
    </form>
  </main>
}
