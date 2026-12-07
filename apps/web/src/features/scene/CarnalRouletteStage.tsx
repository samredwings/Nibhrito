'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { CharacterSummary, RuntimeNarrativeEvent } from '../../lib/api'
import {
  getCarnalRouletteStagePresentation,
  type CarnalRoulettePhase,
} from './carnal-roulette-stage'
import { buildLegacyCarnalRouletteUrl } from './legacy-launch'
import { RealisticScenePreview } from './RealisticScenePreview'
import { createSceneManifest, SCENE_ENVIRONMENTS, type SceneEnvironment } from './scene-manifest'

interface CarnalRouletteStageProps {
  phase: CarnalRoulettePhase
  intensity: number
  participantNames: string[]
  participantCount: number
  participantProfiles: CharacterSummary[]
  sceneSituation: string | null
  busy?: boolean
  onApplyIntensity: (intensity: number) => void
  onAdvance: () => void
  onAftercare: () => void
  onComplete: () => void
  onRuntimeEvent: (eventType: RuntimeNarrativeEvent, data: Record<string, unknown>) => Promise<unknown>
}

export function CarnalRouletteStage({
  phase,
  intensity,
  participantNames,
  participantCount,
  participantProfiles,
  sceneSituation,
  busy = false,
  onApplyIntensity,
  onAdvance,
  onAftercare,
  onComplete,
  onRuntimeEvent,
}: CarnalRouletteStageProps) {
  const [environment, setEnvironment] = useState<SceneEnvironment>('modern-bedroom')
  const sceneManifest = useMemo(() => createSceneManifest(environment), [environment])
  const [runtimeLaunched, setRuntimeLaunched] = useState(false)
  const [launchIntensity, setLaunchIntensity] = useState(intensity)
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [draftIntensity, setDraftIntensity] = useState(intensity)
  const stage = useMemo(() => getCarnalRouletteStagePresentation(phase, intensity), [phase, intensity])
  useEffect(() => setDraftIntensity(intensity), [intensity])
  const runtimeUrl = buildLegacyCarnalRouletteUrl(launchIntensity, participantCount)
  const canLaunch = runtimeUrl !== null
  const syncIntensity = useCallback(() => iframeRef.current?.contentWindow?.postMessage({ namespace: 'nibhrito-carnal-roulette', version: 1, type: 'scene-intensity', intensity: stage.intensity }, window.location.origin), [stage.intensity])
  useEffect(() => { if (runtimeLaunched) syncIntensity() }, [runtimeLaunched, stage.intensity, syncIntensity])

  useEffect(() => {
    if (!runtimeLaunched) return
    const frame = iframeRef.current
    if (!frame) return
    const targetOrigin = window.location.origin
    const profiles = participantProfiles.filter((profile) => profile?.id && profile.name)
    const send = (message: unknown) => frame.contentWindow?.postMessage(message, targetOrigin)
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== targetOrigin || event.source !== frame.contentWindow) return
      const message = event.data
      if (!message || typeof message !== 'object') return
      if (message.type === 'carnal-roulette-ready' && message.version === '2.1') {
        send({ type: 'carnal-roulette-init', version: '2.1', characters: profiles, sceneContext: { phase, intensity, situation: sceneSituation, sceneType: 'bedroom', environment }, narrativeState: { phase, intensity } })
        return
      }
      if (message.type !== 'carnal-roulette-rpc' || message.version !== '2.1' || !Number.isSafeInteger(message.id) || typeof message.method !== 'string') return
      const params = message.params && typeof message.params === 'object' ? message.params as Record<string, unknown> : {}
      const respond = (result: unknown, error?: string) => send({ type: 'carnal-roulette-rpc-response', version: '2.1', id: message.id, ...(error ? { error } : { result }) })
      if (message.method === 'getCharacter') {
        const character = profiles.find((profile) => profile.id === params.characterId)
        respond(character ?? null, character ? undefined : 'Character not found')
      } else if (message.method === 'getSceneContext') {
        respond({ phase, intensity, situation: sceneSituation, sceneType: 'bedroom', environment, active: true, characters: profiles.map(({ id, name }) => ({ id, name })) })
      } else if (message.method === 'getRelationshipState') {
        respond(null, 'Relationship state is not available for this session')
      } else if (message.method === 'getCharacterMedia') {
        const character = profiles.find((profile) => profile.id === params.characterId)
        respond(params.assetType === 'portrait' ? character?.visualProfile?.portraitUrl ?? null : null)
      } else if (message.method === 'triggerNarrativeEvent') {
        const eventType = params.eventType
        if (!['character-mood-change', 'relationship-shift', 'dialogue-trigger'].includes(String(eventType))) {
          respond(null, 'Unsupported narrative event')
        } else {
          void onRuntimeEvent(eventType as RuntimeNarrativeEvent, params.data && typeof params.data === 'object' ? params.data as Record<string, unknown> : {})
            .then((result) => respond(result))
            .catch((cause) => respond(null, cause instanceof Error ? cause.message : 'Could not save runtime event'))
        }
      } else {
        respond(null, `Unsupported parent method: ${message.method}`)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [environment, intensity, onRuntimeEvent, participantProfiles, phase, runtimeLaunched, sceneSituation])

  return (
    <section className="cr-stage" aria-label="Carnal Roulette first-person POV simulation">
      <header className="cr-stage-header">
        <div>
          <span className="cr-eyebrow">CARNAL ROULETTE · FIRST-PERSON POV</span>
          <h3>Interactive adult scene</h3>
          <p className="cr-runtime-participants">Nibhrito cast: {participantNames.filter(Boolean).join(' · ') || 'Adult fictional cast'}</p>
          {participantCount > 0 && participantCount <= 4 ? <p className="cr-runtime-party-size">Party size: {participantCount + 1} total — you and {participantCount} character {participantCount === 1 ? 'partner' : 'partners'}</p> : null}
        </div>
        <span className="cr-live-pill"><i /> {runtimeLaunched ? 'GAME ACTIVE' : 'READY TO ENTER'}</span>
      </header>

      <div className="cr-realistic-scene-toolbar">
        <label htmlFor="cr-environment-select">Environment</label>
        <select id="cr-environment-select" value={environment} onChange={(event) => setEnvironment(event.target.value as SceneEnvironment)}>
          {SCENE_ENVIRONMENTS.map((value) => <option key={value} value={value}>{value.replaceAll('-', ' ')}</option>)}
        </select>
      </div>
      <RealisticScenePreview manifest={sceneManifest} />

      <div className="cr-stage-progress" aria-label={`Nibhrito scene progress ${stage.step} of 5`}>
        <div className="cr-stage-progress-fill" style={{ width: `${stage.progress}%` }} />
      </div>
      <div className="cr-stage-step-labels" aria-hidden="true">
        <span>Intro</span><span>Build</span><span>Intimate</span><span>Climax</span><span>Aftercare</span>
      </div>

      {!runtimeLaunched ? (
        <div className="cr-original-launch">
          <div className="cr-original-launch-copy">
            <span className="cr-eyebrow">IMPORTED FROM YOUR DROPBOX SOURCE</span>
            <h4>Launch the original asset pipeline and POV simulation</h4>
            <p>This loads the supplied scene configurator, player/partner asset slots, body-part mapping, scene presets, partner count, round timer, opt-in kink settings, generation flow, and on-screen interaction wheel—not a replacement avatar preview.</p>
          </div>
          {runtimeUrl === null ? <p className="scene-warning">The original runtime supports one to four character partners. This session currently has {participantCount}; adjust the Nibhrito cast before launching it.</p> : null}
          <button className="cr-action-button cr-action-primary" type="button" disabled={!canLaunch} onClick={() => { setLaunchIntensity(stage.intensity); setRuntimeLaunched(true) }}>
            Enter original Carnal Roulette <span aria-hidden="true">→</span>
          </button>
          <p className="cr-launch-footnote">Recording requires a separate explicit opt-in and remains off by default.</p>
        </div>
      ) : createPortal(
        <div className="cr-legacy-runtime-wrap">
          <div className="cr-legacy-toolbar">
            <div className="cr-legacy-toolbar-title"><strong>Original Carnal Roulette runtime</strong><span>F-11 phase: {stage.phase}</span></div>
            <label className="cr-modal-intensity-label">Intensity {draftIntensity}/10<input className="cr-modal-intensity" aria-label="F-11 intensity while module is open" type="range" min={1} max={10} value={draftIntensity} disabled={busy || stage.isAftercare} onChange={(event) => setDraftIntensity(Number(event.target.value))} /></label>
            <button type="button" className="cr-action-button cr-action-quiet" disabled={busy || draftIntensity === stage.intensity} onClick={() => onApplyIntensity(draftIntensity)}>Apply intensity</button>
            {!stage.isAftercare ? <><button type="button" className="cr-action-button cr-action-primary" disabled={busy} onClick={onAdvance}>Advance phase</button><button type="button" className="cr-action-button cr-action-care" disabled={busy} onClick={onAftercare}>Aftercare</button></> : <button type="button" className="cr-action-button cr-action-primary" disabled={busy} onClick={onComplete}>Finish F-11</button>}
            <button type="button" className="cr-action-button cr-action-quiet" onClick={() => setRuntimeLaunched(false)}>Close module</button>
          </div>
          <iframe
            className="cr-legacy-runtime"
            ref={iframeRef}
            src={runtimeUrl ?? undefined}
            onLoad={syncIntensity}
            title="Original Carnal Roulette first-person POV scene"
            sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-orientation-lock allow-downloads"
            allow="fullscreen"
            referrerPolicy="no-referrer"
          />
        </div>,
        document.body,
      )}

      <div className="cr-stage-controls">
        <div className="cr-intensity-row">
          <label htmlFor="cr-stage-intensity">Nibhrito narrative intensity <strong>{draftIntensity}/10</strong></label>
          <span>Saved to F-11 scene state</span>
        </div>
        <input id="cr-stage-intensity" className="cr-intensity-slider" type="range" min={1} max={10} value={draftIntensity} disabled={busy || stage.isAftercare} onChange={(event) => setDraftIntensity(Number(event.target.value))} />
        <div className="cr-stage-action-row">
          {!stage.isAftercare ? <>
            <button className="cr-action-button cr-action-quiet" type="button" disabled={busy || draftIntensity === stage.intensity} onClick={() => onApplyIntensity(draftIntensity)}>Apply intensity</button>
            <button className="cr-action-button cr-action-primary" type="button" disabled={busy || !stage.canAdvance} onClick={onAdvance}>{busy ? 'Updating…' : 'Advance Nibhrito phase'} <span aria-hidden="true">→</span></button>
            <button className="cr-action-button cr-action-care" type="button" disabled={busy} onClick={onAftercare}>Go to aftercare</button>
          </> : <>
            <p className="cr-aftercare-note">Take a breath. The Nibhrito scene is in its care phase.</p>
            <button className="cr-action-button cr-action-primary" type="button" disabled={busy} onClick={onComplete}>{busy ? 'Saving…' : 'Finish scene'} <span aria-hidden="true">✓</span></button>
          </>}
        </div>
      </div>
    </section>
  )
}
