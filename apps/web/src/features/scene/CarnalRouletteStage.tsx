'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import {
  getCarnalRouletteStagePresentation,
  type CarnalRoulettePhase,
} from './carnal-roulette-stage'

interface CarnalRouletteStageProps {
  phase: CarnalRoulettePhase
  intensity: number
  participantNames: string[]
  busy?: boolean
  onApplyIntensity: (intensity: number) => void
  onAdvance: () => void
  onAftercare: () => void
  onComplete: () => void
}

interface XRSessionLike {
  addEventListener(type: 'end', listener: () => void, options?: { once?: boolean }): void
  end(): Promise<void>
}

interface XRSystemLike {
  isSessionSupported(mode: 'immersive-vr'): Promise<boolean>
  requestSession(mode: 'immersive-vr', options?: { optionalFeatures?: string[] }): Promise<XRSessionLike>
}

interface StageRuntime {
  renderer: THREE.WebGLRenderer
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  root: THREE.Group
  ring: THREE.Mesh<THREE.TorusGeometry, THREE.MeshStandardMaterial>
  accent: THREE.PointLight
  avatars: THREE.Group[]
}

const PHASE_COLOURS: Record<CarnalRoulettePhase, number> = {
  INTRO: 0xc1a77b,
  BUILD: 0x9cba9b,
  INTIMATE: 0x91b6c4,
  CLIMAX: 0xd6a16f,
  AFTERCARE: 0x9dc5b1,
}

function createAvatar(x: number, primary: number, trim: number): THREE.Group {
  const avatar = new THREE.Group()
  avatar.position.set(x, 0, 0)

  const clothing = new THREE.MeshStandardMaterial({ color: primary, roughness: 0.72, metalness: 0.08 })
  const trimMaterial = new THREE.MeshStandardMaterial({ color: trim, roughness: 0.62, metalness: 0.18 })
  const skin = new THREE.MeshStandardMaterial({ color: 0xb88d73, roughness: 0.78 })

  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.34, 0.72, 6, 12), clothing)
  torso.position.y = 1.18
  torso.scale.set(1.08, 1, 0.76)
  torso.castShadow = true
  avatar.add(torso)

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 24, 18), skin)
  head.position.y = 2.02
  head.scale.set(0.86, 1.08, 0.9)
  head.castShadow = true
  avatar.add(head)

  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.212, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.48), trimMaterial)
  hair.position.set(0, 2.09, -0.012)
  hair.castShadow = true
  avatar.add(hair)

  const shoulders = [-1, 1].map((side) => {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.52, 4, 8), clothing)
    arm.position.set(side * 0.39, 1.27, 0)
    arm.rotation.z = side * -0.12
    arm.castShadow = true
    avatar.add(arm)
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 10), skin)
    hand.position.set(side * 0.43, 0.93, 0.015)
    avatar.add(hand)
    return arm
  })

  const legs = [-1, 1].map((side) => {
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.115, 0.61, 5, 10), trimMaterial)
    leg.position.set(side * 0.14, 0.48, 0)
    leg.castShadow = true
    avatar.add(leg)
    return leg
  })

  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.026, 8, 36), trimMaterial)
  belt.rotation.x = Math.PI / 2
  belt.position.y = 0.88
  avatar.add(belt)

  avatar.userData = { shoulders, legs }
  return avatar
}

function createStage(container: HTMLDivElement): StageRuntime {
  const width = Math.max(1, container.clientWidth)
  const height = Math.max(1, container.clientHeight)
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0a1114')
  scene.fog = new THREE.Fog('#0a1114', 9, 24)

  const camera = new THREE.PerspectiveCamera(37, width / height, 0.1, 50)
  camera.position.set(0, 3.1, 8.4)
  camera.lookAt(0, 1.08, 0)

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.setSize(width, height, false)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.xr.enabled = true
  renderer.xr.setReferenceSpaceType('local-floor')
  renderer.domElement.setAttribute('aria-hidden', 'true')
  container.appendChild(renderer.domElement)

  scene.add(new THREE.HemisphereLight(0xc9e3e2, 0x182322, 1.75))
  const keyLight = new THREE.DirectionalLight(0xf2dfc1, 2.4)
  keyLight.position.set(-3.8, 7, 4)
  keyLight.castShadow = true
  keyLight.shadow.mapSize.set(1024, 1024)
  scene.add(keyLight)
  const accent = new THREE.PointLight(0x9cba9b, 18, 13, 2)
  accent.position.set(0, 3.2, -2.2)
  scene.add(accent)

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(6.5, 80),
    new THREE.MeshStandardMaterial({ color: '#101b1b', roughness: 0.84, metalness: 0.22 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -0.08
  floor.receiveShadow = true
  scene.add(floor)

  const root = new THREE.Group()
  scene.add(root)

  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(2.6, 2.78, 0.22, 80),
    new THREE.MeshStandardMaterial({ color: '#1c2a29', roughness: 0.48, metalness: 0.48 }),
  )
  plinth.position.y = 0.03
  plinth.receiveShadow = true
  root.add(plinth)

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(2.45, 0.025, 12, 100),
    new THREE.MeshStandardMaterial({ color: PHASE_COLOURS.INTRO, emissive: PHASE_COLOURS.INTRO, emissiveIntensity: 0.45, metalness: 0.5, roughness: 0.35 }),
  )
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.17
  root.add(ring)

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.84, 0.012, 8, 100),
    new THREE.MeshStandardMaterial({ color: '#658479', emissive: '#47675b', emissiveIntensity: 0.3 }),
  )
  innerRing.rotation.x = Math.PI / 2
  innerRing.position.y = 0.18
  root.add(innerRing)

  const grid = new THREE.GridHelper(14, 28, 0x324744, 0x1d2b2a)
  grid.position.y = -0.065
  const gridMaterials = Array.isArray(grid.material) ? grid.material : [grid.material]
  gridMaterials.forEach((material) => { material.transparent = true; material.opacity = 0.28 })
  scene.add(grid)

  const avatars = [
    createAvatar(-1.05, 0x4d665e, 0xb7a17a),
    createAvatar(1.05, 0x435b70, 0x9fb8bd),
  ]
  avatars[0].rotation.y = Math.PI + 0.22
  avatars[1].rotation.y = Math.PI - 0.22
  avatars.forEach((avatar) => {
    avatar.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })
    root.add(avatar)
  })

  const archMaterial = new THREE.MeshStandardMaterial({ color: '#253632', metalness: 0.4, roughness: 0.58 })
  for (let index = 0; index < 7; index += 1) {
    const angle = Math.PI * 1.08 + (index / 6) * Math.PI * 0.84
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.11, 2.9, 10), archMaterial)
    pillar.position.set(Math.cos(angle) * 3.35, 1.36, Math.sin(angle) * 3.35 - 0.3)
    pillar.castShadow = true
    root.add(pillar)
  }

  const particles = new THREE.Group()
  const particleMaterial = new THREE.MeshBasicMaterial({ color: '#adbea4', transparent: true, opacity: 0.62 })
  for (let index = 0; index < 22; index += 1) {
    const particle = new THREE.Mesh(new THREE.SphereGeometry(0.018 + (index % 3) * 0.007, 8, 8), particleMaterial)
    const angle = (index / 22) * Math.PI * 2
    const radius = 2.8 + (index % 4) * 0.34
    particle.position.set(Math.cos(angle) * radius, 0.5 + (index % 6) * 0.34, Math.sin(angle) * radius - 0.25)
    particles.add(particle)
  }
  root.add(particles)

  return { renderer, scene, camera, root, ring, accent, avatars }
}

export function CarnalRouletteStage({
  phase,
  intensity,
  participantNames,
  busy = false,
  onApplyIntensity,
  onAdvance,
  onAftercare,
  onComplete,
}: CarnalRouletteStageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const runtimeRef = useRef<StageRuntime | null>(null)
  const xrSessionRef = useRef<XRSessionLike | null>(null)
  const [draftIntensity, setDraftIntensity] = useState(intensity)
  const [renderError, setRenderError] = useState(false)
  const [vrAvailable, setVrAvailable] = useState(false)
  const [vrActive, setVrActive] = useState(false)
  const stage = useMemo(() => getCarnalRouletteStagePresentation(phase, intensity), [phase, intensity])
  const names = participantNames.filter(Boolean).slice(0, 2)
  const primaryName = names[0] ?? 'You'
  const partnerName = names[1] ?? 'Story partner'

  useEffect(() => setDraftIntensity(intensity), [intensity])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let active = true
    let resizeObserver: ResizeObserver | null = null

    try {
      const runtime = createStage(container)
      runtimeRef.current = runtime
      const xr = (navigator as Navigator & { xr?: XRSystemLike }).xr
      if (xr && window.isSecureContext) {
        void xr.isSessionSupported('immersive-vr').then((supported) => {
          if (active) setVrAvailable(supported)
        }).catch(() => { if (active) setVrAvailable(false) })
      }

      const resize = () => {
        const width = Math.max(1, container.clientWidth)
        const height = Math.max(1, container.clientHeight)
        runtime.camera.aspect = width / height
        runtime.camera.updateProjectionMatrix()
        runtime.renderer.setSize(width, height, false)
      }
      resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(container)

      const clock = new THREE.Clock()
      runtime.renderer.setAnimationLoop(() => {
        const elapsed = clock.getElapsedTime()
        runtime.avatars[0].position.y = Math.sin(elapsed * 1.25) * 0.025
        runtime.avatars[1].position.y = Math.sin(elapsed * 1.25 + 1.2) * 0.025
        runtime.ring.rotation.z = Math.sin(elapsed * 0.18) * 0.025
        runtime.root.rotation.y = Math.sin(elapsed * 0.12) * 0.045
        runtime.renderer.render(runtime.scene, runtime.camera)
      })
    } catch {
      setRenderError(true)
    }

    return () => {
      active = false
      resizeObserver?.disconnect()
      const runtime = runtimeRef.current
      runtimeRef.current = null
      if (runtime) {
        runtime.renderer.setAnimationLoop(null)
        runtime.scene.traverse((child) => {
          if (child instanceof THREE.Mesh || child instanceof THREE.Line || child instanceof THREE.LineSegments) {
            child.geometry.dispose()
            const materials = Array.isArray(child.material) ? child.material : [child.material]
            materials.forEach((material) => material.dispose())
          }
        })
        runtime.renderer.dispose()
        runtime.renderer.domElement.remove()
      }
      void xrSessionRef.current?.end().catch(() => undefined)
      xrSessionRef.current = null
    }
  }, [])

  useEffect(() => {
    const runtime = runtimeRef.current
    if (!runtime) return
    const colour = PHASE_COLOURS[phase]
    runtime.ring.material.color.setHex(colour)
    runtime.ring.material.emissive.setHex(colour)
    runtime.ring.material.emissiveIntensity = 0.18 + stage.intensity * 0.055
    runtime.accent.color.setHex(colour)
    runtime.accent.intensity = 9 + stage.intensity * 1.3
  }, [phase, stage.intensity])

  async function enterVr() {
    const xr = (navigator as Navigator & { xr?: XRSystemLike }).xr
    const renderer = runtimeRef.current?.renderer
    if (!xr || !renderer || busy) return
    try {
      const session = await xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] })
      await renderer.xr.setSession(session as never)
      xrSessionRef.current = session
      setVrActive(true)
      session.addEventListener('end', () => {
        xrSessionRef.current = null
        setVrActive(false)
      }, { once: true })
    } catch {
      setVrAvailable(false)
    }
  }

  return (
    <section className="cr-stage" aria-label="Carnal Roulette interactive 3D stage">
      <div className="cr-stage-header">
        <div>
          <span className="cr-eyebrow">CARNAL ROULETTE · IMMERSIVE STAGE</span>
          <h3>Scene studio</h3>
        </div>
        <span className="cr-live-pill"><i /> {vrActive ? 'VR SESSION' : '3D PREVIEW'}</span>
      </div>

      <div className={`cr-stage-viewport${renderError ? ' cr-stage-unavailable' : ''}`}>
        <div ref={containerRef} className="cr-stage-canvas" />
        {renderError ? (
          <div className="cr-render-fallback">
            <span className="cr-fallback-orbit">✦</span>
            <strong>3D preview unavailable</strong>
            <span>Your scene controls are still ready below.</span>
          </div>
        ) : null}
        <div className="cr-stage-overlay cr-stage-overlay-top">
          <span>SCENE {String(stage.step).padStart(2, '0')} / 05</span>
          <span>{stage.intensity} / 10 INTENSITY</span>
        </div>
        <div className="cr-avatar-name cr-avatar-name-left"><span />{primaryName}</div>
        <div className="cr-avatar-name cr-avatar-name-right"><span />{partnerName}</div>
        <div className="cr-stage-caption">
          <span>{stage.phase}</span>
          <strong>{stage.title}</strong>
          <p>{stage.description}</p>
        </div>
      </div>

      <div className="cr-stage-progress" aria-label={`Scene progress ${stage.step} of 5`}>
        <div className="cr-stage-progress-fill" style={{ width: `${stage.progress}%` }} />
      </div>
      <div className="cr-stage-step-labels" aria-hidden="true">
        <span>Intro</span><span>Build</span><span>Moment</span><span>Peak</span><span>Care</span>
      </div>

      <div className="cr-stage-controls">
        <div className="cr-intensity-row">
          <label htmlFor="cr-stage-intensity">Scene intensity <strong>{draftIntensity}/10</strong></label>
          <span>Adjust at any time</span>
        </div>
        <input
          id="cr-stage-intensity"
          className="cr-intensity-slider"
          type="range"
          min={1}
          max={10}
          value={draftIntensity}
          disabled={busy || stage.isAftercare}
          onChange={(event) => setDraftIntensity(Number(event.target.value))}
        />
        <div className="cr-stage-action-row">
          {!stage.isAftercare ? (
            <>
              <button className="cr-action-button cr-action-quiet" type="button" disabled={busy || draftIntensity === stage.intensity} onClick={() => onApplyIntensity(draftIntensity)}>
                Apply intensity
              </button>
              <button className="cr-action-button cr-action-primary" type="button" disabled={busy || !stage.canAdvance} onClick={onAdvance}>
                {busy ? 'Updating…' : 'Advance phase'} <span aria-hidden="true">→</span>
              </button>
              <button className="cr-action-button cr-action-care" type="button" disabled={busy} onClick={onAftercare}>
                Go to aftercare
              </button>
            </>
          ) : (
            <>
              <p className="cr-aftercare-note">Take a breath. The scene is in its care phase.</p>
              <button className="cr-action-button cr-action-primary" type="button" disabled={busy} onClick={onComplete}>
                {busy ? 'Saving…' : 'Finish scene'} <span aria-hidden="true">✓</span>
              </button>
            </>
          )}
          {vrAvailable ? (
            <button className="cr-action-button cr-action-vr" type="button" disabled={busy || vrActive} onClick={() => void enterVr()}>
              {vrActive ? 'VR active' : 'Enter VR'}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
