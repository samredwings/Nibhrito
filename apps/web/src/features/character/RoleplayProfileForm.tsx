'use client'

import { useEffect, useState, type FormEvent } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import ApiConnectionForm from '../../components/network/ApiConnectionForm'
import { api, setPin, type CharacterSummary } from '../../lib/api'
import { getApiBaseUrl, isApiConnectionError } from '../../lib/api-config'
import { buildRoleplayInstructions } from './roleplay-profile'
import { isValidCharacterTags, parseCharacterTags } from './character-tags'
import { preparePortraitImage } from './character-portrait'
import { createRandomGymCharacterSeed, GYM_CHARACTER_DATASET_SOURCE } from './gym-character-dataset'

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
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [portraitUrl, setPortraitUrl] = useState('')
  const [portraitFileName, setPortraitFileName] = useState('')
  const [portraitBusy, setPortraitBusy] = useState(false)
  const [tagsText, setTagsText] = useState('')
  const [age, setAge] = useState('')
  const [gender, setGender] = useState('')
  const [pronouns, setPronouns] = useState('')
  const [species, setSpecies] = useState('')
  const [occupation, setOccupation] = useState('')
  const [appearance, setAppearance] = useState('')
  const [language, setLanguage] = useState('en')
  const [role, setRole] = useState(ROLE_OPTIONS[0])
  const [customRole, setCustomRole] = useState('')
  const [dynamic, setDynamic] = useState('Switch / flexible')
  const [relationship, setRelationship] = useState('Open-ended')
  const [traits, setTraits] = useState<string[]>([])
  const [personalityNotes, setPersonalityNotes] = useState('')
  const [initiative, setInitiative] = useState(3)
  const [pacing, setPacing] = useState('Slow-burn')
  const [narrationStyle, setNarrationStyle] = useState('Balanced')
  const [perspective, setPerspective] = useState('First-person (character voice)')
  const [adultContent, setAdultContent] = useState('Explicit only when invited')
  const [consentApproach, setConsentApproach] = useState('Ask before escalation')
  const [voiceStyle, setVoiceStyle] = useState('')
  const [backstory, setBackstory] = useState('')
  const [scenario, setScenario] = useState('')
  const [greeting, setGreeting] = useState('')
  const [exampleDialogue, setExampleDialogue] = useState('')
  const [keyMemories, setKeyMemories] = useState('')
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
  const tags = parseCharacterTags(tagsText)

  useEffect(() => {
    try {
      getApiBaseUrl()
    } catch {
      setConnectionRequired(true)
    }
  }, [])

  async function uploadPortrait(file?: File) {
    if (!file || portraitBusy) return
    setError(null)
    setPortraitBusy(true)
    try {
      const dataUrl = await preparePortraitImage(file)
      setPortraitUrl(dataUrl)
      setPortraitFileName(file.name)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not prepare this portrait image.')
    } finally {
      setPortraitBusy(false)
    }
  }

  function toggleTrait(trait: string) {
    setTraits((previous) => previous.includes(trait)
      ? previous.filter((item) => item !== trait)
      : [...previous, trait])
  }

  function applyGymCharacterStarter() {
    const seed = createRandomGymCharacterSeed()
    setName(seed.name)
    setTitle(seed.title)
    setDescription(seed.description)
    setPortraitUrl('')
    setPortraitFileName('')
    setAge('')
    setGender('')
    setPronouns('')
    setOccupation(seed.occupation)
    setAppearance(seed.appearance)
    setTraits(seed.traits)
    setPersonalityNotes(seed.personality)
    setRole(seed.role)
    setRelationship(seed.relationship)
    setInitiative(seed.initiative)
    setVoiceStyle(seed.voiceStyle)
    setBackstory('')
    setKeyMemories('')
    setScenario(seed.scenario)
    setGreeting(seed.greeting)
    setExampleDialogue('')
    setTagsText(seed.tags.join(', '))
    setAdultConfirmation(false)
    setError(null)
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
    if (!isValidCharacterTags(tags)) {
      setError('Use no more than 12 tags, with each tag 40 characters or fewer.')
      return
    }
    if (portraitUrl.trim() && !(/^https?:\/\//i.test(portraitUrl.trim()) || /^data:image\/(?:jpeg|png|webp);base64,/i.test(portraitUrl.trim()))) {
      setError('Use a valid HTTPS or HTTP portrait image URL.')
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
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        portraitUrl: portraitUrl.trim() || undefined,
        age: Number(age),
        gender: gender.trim() || undefined,
        pronouns: pronouns.trim() || undefined,
        species: species.trim() || undefined,
        occupation: occupation.trim() || undefined,
        appearance: appearance.trim() || undefined,
        personality: [traits.length ? traits.join(', ') : '', personalityNotes.trim()].filter(Boolean).join('. ') || undefined,
        backstory: backstory.trim() || undefined,
        scenario: scenario.trim() || undefined,
        greeting: greeting.trim() || undefined,
        exampleDialogue: exampleDialogue.trim() || undefined,
        keyMemories: keyMemories.trim() || undefined,
        tags,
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

      <section className="character-template-panel" aria-label="Gym and fitness character starter dataset">
        <div className="character-template-copy">
          <p className="eyebrow">STARTER DATASET · HUGGING FACE</p>
          <h2>Gym &amp; fitness character</h2>
          <p>Fill in a randomized name, appearance, personality, training setting, and opening line. Every field stays editable. Age and adult confirmation are intentionally left for you to set.</p>
          <p className="character-template-source">Adapted from the <a href={GYM_CHARACTER_DATASET_SOURCE.url} target="_blank" rel="noreferrer">DeepSite Project on Hugging Face</a>.</p>
        </div>
        <button className="character-template-button" type="button" onClick={applyGymCharacterStarter}>
          <span aria-hidden="true">⚄</span>
          Randomize gym character
        </button>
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
              <span>Character title <em>optional</em></span>
              <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="e.g. The quiet archivist" />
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
              <span>Pronouns <em>optional</em></span>
              <input value={pronouns} onChange={(event) => setPronouns(event.target.value)} maxLength={40} placeholder="e.g. she/her, they/them" />
            </label>
            <label className="character-field">
              <span>Species / identity <em>optional</em></span>
              <input value={species} onChange={(event) => setSpecies(event.target.value)} maxLength={80} placeholder="e.g. human, elf, vampire" />
            </label>
            <label className="character-field">
              <span>Occupation / role <em>optional</em></span>
              <input value={occupation} onChange={(event) => setOccupation(event.target.value)} maxLength={120} placeholder="e.g. archivist, detective, musician" />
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
            <div><span className="character-step">02</span><div><h2>Character card</h2><p>The portrait and short introduction people see in your private library.</p></div></div>
            <span className="character-required">PRIVATE</span>
          </div>
          <div className="character-grid">
            <label className="character-field character-field-wide">
              <span>Portrait image <em>optional</em></span>
              <input type="url" value={portraitUrl.startsWith('data:') ? '' : portraitUrl} onChange={(event) => { setPortraitUrl(event.target.value); setPortraitFileName('') }} maxLength={2048} placeholder="Paste an image URL, or upload a portrait below" />
              <span className="character-help">Upload a JPEG, PNG or WebP, or paste an HTTPS image URL. Uploaded images are resized and stored inside your private workspace.</span>
              <input className="character-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadPortrait(event.target.files?.[0])} disabled={portraitBusy} />
              {portraitBusy ? <span className="character-help">Preparing portrait…</span> : null}
              {portraitFileName ? <span className="character-upload-success">Portrait uploaded: {portraitFileName}</span> : null}
              {portraitUrl ? <button className="character-remove-portrait" type="button" onClick={() => { setPortraitUrl(''); setPortraitFileName('') }}>Remove portrait</button> : null}
            </label>
            {portraitUrl.trim() ? <div className="character-portrait-preview"><Image src={portraitUrl} alt={`${name || 'Character'} portrait preview`} width={180} height={180} unoptimized /><span>Portrait preview</span></div> : <div className="character-portrait-empty"><span aria-hidden="true">✦</span><span>Portrait preview</span></div>}
            <label className="character-field character-field-wide">
              <span>Short description <em>optional</em></span>
              <textarea value={description} onChange={(event) => setDescription(event.target.value)} rows={2} maxLength={1000} placeholder="A concise introduction that captures who this character is and what makes them interesting…" />
            </label>
            <label className="character-field character-field-wide">
              <span>Tags <em>up to 12</em></span>
              <input value={tagsText} onChange={(event) => setTagsText(event.target.value)} placeholder="slow-burn, mystery, fantasy, witty" />
              <span className="character-help">Separate tags with commas or new lines. {tags.length}/12 selected.</span>
              {tags.length > 0 ? <div className="character-chip-row">{tags.map((tag) => <span className="character-chip is-active" key={tag}>{tag}</span>)}</div> : null}
              {!isValidCharacterTags(tags) ? <span className="character-inline-error">Use 12 tags or fewer; each tag must be 40 characters or less.</span> : null}
            </label>
          </div>
          <p className="character-footer-note">Visibility: Private. Public character publishing is not available in this local-first workspace yet.</p>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">03</span><div><h2>Role & dynamic</h2><p>How they show up in a scene and relate to your character.</p></div></div>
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
            <label className="character-field character-field-wide">
              <span>Personality &amp; behavior notes <em>optional</em></span>
              <textarea value={personalityNotes} onChange={(event) => setPersonalityNotes(event.target.value)} rows={3} maxLength={4000} placeholder="Distinctive habits, motivations, temperament, and the way they respond to other people…" />
              <span className="character-help">These notes are saved alongside the selected personality traits.</span>
            </label>
          </div>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">04</span><div><h2>Appearance & background</h2><p>Give the character a consistent look, history and personal context.</p></div></div>
          </div>
          <div className="character-grid">
            <label className="character-field character-field-wide"><span>Physical appearance</span><textarea value={appearance} onChange={(event) => setAppearance(event.target.value)} rows={3} maxLength={4000} placeholder="Build, facial features, hair, eyes, distinctive details, clothing and usual presentation…" /></label>
            <label className="character-field character-field-wide"><span>Backstory <em>optional</em></span><textarea value={backstory} onChange={(event) => setBackstory(event.target.value)} rows={4} maxLength={20000} placeholder="Origins, formative events, relationships, motivations, secrets, fears and ambitions…" /></label>
            <label className="character-field character-field-wide"><span>Key memories & facts <em>optional</em></span><textarea value={keyMemories} onChange={(event) => setKeyMemories(event.target.value)} rows={3} maxLength={4000} placeholder="Important facts the character should consistently remember: promises, relationships, dates, preferences and ongoing threads…" /></label>
          </div>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">05</span><div><h2>Performance</h2><p>Set how the character speaks, initiates, and moves a scene forward.</p></div></div>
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
          </div>
          <div className="character-toggle-list">
            <label><input type="checkbox" checked={stayInCharacter} onChange={(event) => setStayInCharacter(event.target.checked)} /><span><strong>Stay in character</strong><small>Keep voice, history, and emotional continuity consistent.</small></span></label>
            <label><input type="checkbox" checked={proactiveHooks} onChange={(event) => setProactiveHooks(event.target.checked)} /><span><strong>Initiate natural scene hooks</strong><small>Ask questions and introduce small actions without forcing outcomes.</small></span></label>
          </div>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">06</span><div><h2>Scenario & first message</h2><p>Set the opening situation and give the character a strong first-contact voice.</p></div></div>
          </div>
          <div className="character-grid">
            <label className="character-field character-field-wide">
              <span>Scenario <em>optional</em></span>
              <textarea value={scenario} onChange={(event) => setScenario(event.target.value)} rows={4} maxLength={6000} placeholder="Where are they? What is happening now? What does the character want, and what brings the user into the scene?" />
            </label>
            <label className="character-field character-field-wide">
              <span>Greeting / opening message <em>optional</em></span>
              <textarea value={greeting} onChange={(event) => setGreeting(event.target.value)} rows={4} maxLength={3000} placeholder="Write the first message in the character's voice. Leave the user's actions, thoughts and reply open." />
              <span className="character-help">You can use {'{{user}}'} for the user&apos;s display name and {'{{char}}'} for the character&apos;s name.</span>
            </label>
            <label className="character-field character-field-wide">
              <span>Example dialogue <em>optional</em></span>
              <textarea value={exampleDialogue} onChange={(event) => setExampleDialogue(event.target.value)} rows={5} maxLength={5000} placeholder={'{{char}}: “I notice more than I say.”\n{{user}}: “What do you mean?”\n{{char}}: “You always look at the door before you leave.”'} />
              <span className="character-help">Use short samples to demonstrate vocabulary, rhythm, humour, emotional reactions and narration style.</span>
            </label>
          </div>
        </section>

        <section className="character-card">
          <div className="character-section-heading">
            <div><span className="character-step">07</span><div><h2>Adult roleplay preferences</h2><p>Set the content ceiling; a scene still needs its own clear invitation and consent.</p></div></div>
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
            <div><span className="character-step">08</span><div><h2>Save the character</h2><p>Profile instructions are stored with the character and included in future replies.</p></div></div>
          </div>
          <label className="character-field">
            <span>Local workspace PIN</span>
            <input type="password" autoComplete="current-password" value={pin} onChange={(event) => setPinValue(event.target.value)} required placeholder="Your Nibhrito PIN" />
          </label>
          {error ? <p className="character-error" role="alert">{error}</p> : null}
          <button className="character-submit" type="submit" disabled={busy || portraitBusy || !name.trim() || !age || Number(age) < 18 || !adultConfirmation || !pin.trim() || !isValidCharacterTags(tags)}>
            {busy ? 'Saving profile…' : 'Save character profile →'}
          </button>
          <p className="character-footer-note">Your profile stays in your private Nibhrito workspace.</p>
        </section>
      </form>
    </main>
  )
}
