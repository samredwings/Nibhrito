'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import ApiConnectionForm from '../../components/network/ApiConnectionForm'
import { api, setPin, type CharacterSummary } from '../../lib/api'
import { getApiBaseUrl, isApiConnectionError } from '../../lib/api-config'
import { buildRoleplayInstructions } from './roleplay-profile'

const TRAITS = [
  'Confident', 'Shy', 'Teasing', 'Affectionate', 'Guarded', 'Protective',
  'Witty', 'Assertive', 'Curious', 'Patient', 'Mischievous', 'Reserved',
  'Tender', 'Bold', 'Jealous', 'Playful',
]

const ROLE_OPTIONS = [
  'Lead / initiator', 'Responsive partner', 'Switch / flexible',
  'Equal / collaborative', 'Rival / antagonist', 'Protector / guardian',
  'Mentor / guide', 'Custom role',
]

const INITIATIVE_LABELS = [
  'Waits for cues', 'Mostly responsive', 'Balanced', 'Often initiates', 'Proactive',
]

export function RoleplayProfileForm() {
  const router = useRouter()
  const [pin, setPinValue] = useState('')
  const [name, setName] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [language, setLanguage] = useState('en')
  const [role, setRole] = useState(ROLE_OPTIONS[0])
  const [customRole, setCustomRole] = useState('')
  const [dynamic, setDynamic] = useState('Switch / flexible')
  const [relationship, setRelationship] = useState('Open-ended')
  const [traits, setTraits] = useState<string[]>([])
  const [initiative, setInitiative] = useState(3)
  const [pacing, setPacing] = useState('Slow-burn')
  const [narrationStyle, setNarrationStyle] = useState('Balanced')
  const [perspective, setPerspective] = useState('First-person (character voice)')
  const [adultContent, setAdultContent] = useState('Explicit only when invited')
  const [consentApproach, setConsentApproach] = useState('Ask before escalation')
  const [voiceStyle, setVoiceStyle] = useState('')
  const [backstory, setBackstory] = useState('')
  const [hardLimits, setHardLimits] = useState('')
  const [softBoundaries, setSoftBoundaries] = useState('')
  const [notes, setNotes] = useState('')
  const [stayInCharacter, setStayInCharacter] = useState(true)
  const [proactiveHooks, setProactiveHooks] = useState(true)
  const [adultConfirmation, setAdultConfirmation] = useState(false)
  const [busy, setBusy] = useState(false)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [connectionRequired, setConnectionRequired] = useState(false)
  const [savedCharacter, setSavedCharacter] = useState<CharacterSummary | null>(null)

  useEffect(() => {
    try {
      getApiBaseUrl()
    } catch {
      setConnectionRequired(true)
    }
  }, [])

  function toggleTrait(trait: string) {
    setTraits((previous) => previous.includes(trait)
      ? previous.filter((item) => item !== trait)
      : [...previous, trait])
  }

  async function saveCharacter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (!pin.trim()) {
      setError('Enter the local PIN for this Nibhrito workspace.')
      return
    }
    if (!Number.isInteger(Number(age)) || Number(age) < 18 || Number(age) > 150) {
      setError('Set the character’s age to 18 or older.')
      return
    }
    if (!adultConfirmation) {
      setError('Confirm that this is a fictional adult character before saving.')
      return
    }
    if (role === 'Custom role' && !customRole.trim()) {
      setError('Describe the character’s role, or choose one of the presets.')
      return
    }

    setBusy(true)
    setPin(pin.trim())
    try {
      const roleplayInstructions = buildRoleplayInstructions({
        role,
        customRole,
        dynamic,
        relationship,
        traits,
        initiative,
        pacing,
        narrationStyle,
        perspective,
        adultContent,
        consentApproach,
        hardLimits,
        softBoundaries,
        notes,
        stayInCharacter,
        proactiveHooks,
      })
      const character = await api.createCharacter({
        name: name.trim(),
        age: Number(age),
        gender: gender.trim() || undefined,
        personality: traits.length ? traits.join(', ') : undefined,
        backstory: backstory.trim() || undefined,
        voiceStyle: voiceStyle.trim() || undefined,
        roleplayInstructions,
        language,
      })
      setSavedCharacter(character)
    } catch (cause) {
      if (isApiConnectionError(cause)) {
        setConnectionRequired(true)
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not save this character.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function startRoleplay() {
    if (!savedCharacter || starting) return
    setStarting(true)
    setError(null)
    try {
      const session = await api.createSession({
        title: 'A story with ' + savedCharacter.name,
        mode: 'CHARACTER_FIRST',
        language,
        characterIds: [savedCharacter.id],
      })
      router.push('/sessions/view/index.html?id=' + encodeURIComponent(session.id))
    } catch (cause) {
      if (isApiConnectionError(cause)) {
        setConnectionRequired(true)
      } else {
        setError(cause instanceof Error ? cause.message : 'Could not start the roleplay.')
      }
    } finally {
      setStarting(false)
    }
  }

  if (savedCharacter) {
    return (
      <main className="shell character-shell">
        <header className="topbar">
          <Link className="brand" href="/">Nibhrito</Link>
          <span className="local-label">CHARACTER STUDIO · PRIVATE</span>
        </header>
        <section className="character-success">
          <span className="character-success-mark" aria-hidden="true">✓</span>
          <p className="eyebrow">PROFILE SAVED</p>
          <h1>{savedCharacter.name} is ready.</h1>
          <p className="intro">The role, voice, pacing, and boundary instructions are now part of this character’s generation context.</p>
          <div className="character-success-actions">
            <button className="character-submit" type="button" onClick={() => void startRoleplay()} disabled={starting}>
              {starting ? 'Opening…' : 'Start roleplay →'}
            </button>
            <Link className="character-back-link" href="/">Back to workspace</Link>
          </div>
          {error ? <p className="character-error" role="alert">{error}</p> : null}
        </section>
      </main>
    )
  }

  return (
    <main className="shell character-shell">
      <header className="topbar">
        <Link className="brand" href="/">Nibhrito</Link>
        <span className="local-label">CHARACTER STUDIO · PRIVATE</span>
      </header>

      <section className="character-hero">
        <p className="eyebrow">CHARACTER STUDIO · ADULT FICTION ONLY</p>
        <h1>Build someone who feels real.</h1>
        <p className="intro">Define the role, rhythm, voice, and boundaries once. Nibhrito will carry those instructions into every reply.</p>
      </section>

      {connectionRequired ? (
        <ApiConnectionForm
          message="Connect to your Nibhrito API to save this character profile."
          onConnected={() => setConnectionRequired(false)}
        />
      ) : null}

      <form className="character-form" onSubmit={(event) => void saveCharacter(event)}>
        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">01</span><div><h2>Identity</h2><p>The facts the character must never contradict.</p></div></div>
            <span className="character-required">REQUIRED</span>
          </div>
          <div className="character-grid">
            <label className="character-field">
              <span>Character name</span>
              <input value={name} onChange={(event) => setName(event.target.value)} maxLength={200} placeholder="e.g. Mira" required />
            </label>
            <label className="character-field">
              <span>Age <em>18+ required</em></span>
              <input type="number" min={18} max={150} step={1} value={age} onChange={(event) => setAge(event.target.value)} placeholder="Age in years" required />
            </label>
            <label className="character-field">
              <span>Gender / identity <em>optional</em></span>
              <input value={gender} onChange={(event) => setGender(event.target.value)} maxLength={50} placeholder="How the character identifies" />
            </label>
            <label className="character-field">
              <span>Response language</span>
              <select value={language} onChange={(event) => setLanguage(event.target.value)}>
                <option value="en">English</option>
                <option value="bn">বাংলা</option>
              </select>
            </label>
          </div>
          <label className="character-consent-check">
            <input type="checkbox" checked={adultConfirmation} onChange={(event) => setAdultConfirmation(event.target.checked)} />
            <span>This is a fictional character and the age above is accurate (18 or older).</span>
          </label>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">02</span><div><h2>Role & dynamic</h2><p>How they show up in a scene and relate to your character.</p></div></div>
          </div>
          <div className="character-grid">
            <label className="character-field">
              <span>Scene role</span>
              <select value={role} onChange={(event) => setRole(event.target.value)}>
                {ROLE_OPTIONS.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </label>
            {role === 'Custom role' ? (
              <label className="character-field">
                <span>Describe the role</span>
                <input value={customRole} onChange={(event) => setCustomRole(event.target.value)} maxLength={120} placeholder="e.g. rival detective, mysterious host" />
              </label>
            ) : null}
            <label className="character-field">
              <span>Role dynamic</span>
              <select value={dynamic} onChange={(event) => setDynamic(event.target.value)}>
                <option>Dominant / leading</option>
                <option>Submissive / responsive</option>
                <option>Switch / flexible</option>
                <option>Mutual / equal</option>
                <option>Not defined</option>
              </select>
            </label>
            <label className="character-field">
              <span>Relationship to your character</span>
              <select value={relationship} onChange={(event) => setRelationship(event.target.value)}>
                <option>Open-ended</option>
                <option>Strangers</option>
                <option>Friends</option>
                <option>Rivals</option>
                <option>Flirting / new attraction</option>
                <option>Established partners</option>
                <option>Complicated history</option>
              </select>
            </label>
            <label className="character-field character-field-wide">
              <span>Core personality</span>
              <span className="character-help">Select the traits that should shape their reactions and decisions.</span>
              <div className="character-chip-row">
                {TRAITS.map((trait) => (
                  <button key={trait} type="button" className={'character-chip' + (traits.includes(trait) ? ' is-active' : '')} aria-pressed={traits.includes(trait)} onClick={() => toggleTrait(trait)}>{trait}</button>
                ))}
              </div>
            </label>
          </div>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">03</span><div><h2>Performance</h2><p>Set how the character speaks, initiates, and moves a scene forward.</p></div></div>
          </div>
          <div className="character-grid">
            <div className="character-field character-field-wide">
              <div className="character-range-heading"><label htmlFor="character-initiative">Initiative</label><strong>{INITIATIVE_LABELS[initiative - 1]}</strong></div>
              <input id="character-initiative" className="character-range" type="range" min={1} max={5} value={initiative} onChange={(event) => setInitiative(Number(event.target.value))} />
              <div className="character-range-ends"><span>Waits for cues</span><span>Starts the action</span></div>
            </div>
            <label className="character-field">
              <span>Scene pacing</span>
              <select value={pacing} onChange={(event) => setPacing(event.target.value)}>
                <option>Slow-burn</option><option>Balanced</option><option>Fast-moving</option>
              </select>
            </label>
            <label className="character-field">
              <span>Narration style</span>
              <select value={narrationStyle} onChange={(event) => setNarrationStyle(event.target.value)}>
                <option>Dialogue-led</option><option>Balanced</option><option>Descriptive / cinematic</option>
              </select>
            </label>
            <label className="character-field">
              <span>Point of view</span>
              <select value={perspective} onChange={(event) => setPerspective(event.target.value)}>
                <option>First-person (character voice)</option><option>Third-person narration</option>
              </select>
            </label>
            <label className="character-field">
              <span>Voice & speech habits <em>optional</em></span>
              <input value={voiceStyle} onChange={(event) => setVoiceStyle(event.target.value)} maxLength={200} placeholder="e.g. dry wit, short sentences, gentle tone" />
            </label>
            <label className="character-field character-field-wide">
              <span>Backstory <em>optional</em></span>
              <textarea value={backstory} onChange={(event) => setBackstory(event.target.value)} rows={3} maxLength={5000} placeholder="Key history, motivations, secrets, and details worth remembering…" />
            </label>
          </div>
          <div className="character-toggle-list">
            <label><input type="checkbox" checked={stayInCharacter} onChange={(event) => setStayInCharacter(event.target.checked)} /><span><strong>Stay in character</strong><small>Keep voice, history, and emotional continuity consistent.</small></span></label>
            <label><input type="checkbox" checked={proactiveHooks} onChange={(event) => setProactiveHooks(event.target.checked)} /><span><strong>Initiate natural scene hooks</strong><small>Ask questions and introduce small actions without forcing outcomes.</small></span></label>
          </div>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">04</span><div><h2>Adult roleplay preferences</h2><p>Set the content ceiling; a scene still needs its own clear invitation and consent.</p></div></div>
            <span className="character-18">18+</span>
          </div>
          <div className="character-grid">
            <label className="character-field">
              <span>Content preference</span>
              <select value={adultContent} onChange={(event) => setAdultContent(event.target.value)}>
                <option>Off — keep it non-sexual</option>
                <option>Suggestive only — fade to black</option>
                <option>Explicit only when invited</option>
              </select>
            </label>
            <label className="character-field">
              <span>Consent style</span>
              <select value={consentApproach} onChange={(event) => setConsentApproach(event.target.value)}>
                <option>Ask before escalation</option>
                <option>Check in at major shifts</option>
                <option>Use only clear, explicit cues</option>
              </select>
            </label>
            <label className="character-field">
              <span>Hard limits <em>optional</em></span>
              <textarea value={hardLimits} onChange={(event) => setHardLimits(event.target.value)} rows={3} maxLength={1500} placeholder="Absolute no-go topics or actions. These are never crossed." />
            </label>
            <label className="character-field">
              <span>Soft boundaries <em>optional</em></span>
              <textarea value={softBoundaries} onChange={(event) => setSoftBoundaries(event.target.value)} rows={3} maxLength={1500} placeholder="Topics that need a check-in or a slower approach." />
            </label>
            <label className="character-field character-field-wide">
              <span>Additional roleplay instructions <em>optional</em></span>
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} rows={3} maxLength={3000} placeholder="Specific mannerisms, recurring behaviours, setting rules, or role-specific details…" />
            </label>
          </div>
          <p className="character-safety-note">Hard limits are treated as absolute. The character will not decide your dialogue, thoughts, feelings, consent, or actions, and will pause when a cue is unclear.</p>
        </section>

        <section className="character-card character-final-card">
          <div className="character-section-heading">
            <div><span className="character-step">05</span><div><h2>Save the character</h2><p>Profile instructions are stored with the character and included in future replies.</p></div></div>
          </div>
          <label className="character-field">
            <span>Local workspace PIN</span>
            <input type="password" autoComplete="current-password" value={pin} onChange={(event) => setPinValue(event.target.value)} required placeholder="Your Nibhrito PIN" />
          </label>
          {error ? <p className="character-error" role="alert">{error}</p> : null}
          <button className="character-submit" type="submit" disabled={busy || !name.trim() || !age || Number(age) < 18 || !adultConfirmation || !pin.trim()}>
            {busy ? 'Saving profile…' : 'Save character profile →'}
          </button>
          <p className="character-footer-note">Your profile stays in your private Nibhrito workspace.</p>
        </section>
      </form>
    </main>
  )
}
