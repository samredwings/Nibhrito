'use client'

import { useEffect, useRef, useState } from 'react'
import type { SceneManifest } from './scene-manifest'

interface RealisticScenePreviewProps {
  manifest: SceneManifest
}

type PreviewStatus = 'loading' | 'ready' | 'fallback'

export function RealisticScenePreview({ manifest }: RealisticScenePreviewProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const [status, setStatus] = useState<PreviewStatus>('loading')

  useEffect(() => {
    let cancelled = false
    let cleanup: (() => void) | undefined
    setStatus('loading')

    void import('three').then((THREE) => {
      if (cancelled || !hostRef.current) return
      const host = hostRef.current
      try {
        const scene = new THREE.Scene()
        scene.background = new THREE.Color('#171b1b')
        scene.fog = new THREE.Fog('#171b1b', 13, 25)
        const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 60)
        const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
        const autoHighQuality = window.matchMedia('(min-width: 760px)').matches && (navigator.hardwareConcurrency || 4) >= 6
        const useShadows = manifest.quality === 'high' || (manifest.quality === 'auto' && autoHighQuality)
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, manifest.quality === 'high' ? 1.75 : 1.25))
        renderer.shadowMap.enabled = useShadows
        renderer.shadowMap.type = THREE.PCFSoftShadowMap
        renderer.outputColorSpace = THREE.SRGBColorSpace
        renderer.toneMapping = THREE.ACESFilmicToneMapping
        renderer.toneMappingExposure = 1.12
        renderer.domElement.className = 'cr-realistic-scene-canvas'
        renderer.domElement.setAttribute('aria-hidden', 'true')
        host.appendChild(renderer.domElement)

        const palette = manifest.environment === 'modern-lounge'
          ? { floor: '#8a7867', wall: '#b8afa1', accent: '#536c66', fabric: '#7a827b' }
          : manifest.environment === 'hotel-suite'
            ? { floor: '#76695e', wall: '#c5bba9', accent: '#806b52', fabric: '#9a8a78' }
            : { floor: '#8c8174', wall: '#c8c0b2', accent: '#53635d', fabric: '#8e9690' }

        const makeSurfaceTexture = (kind: 'wood' | 'fabric' | 'floor' | 'wall') => {
          const canvas = document.createElement('canvas')
          canvas.width = 512
          canvas.height = 512
          const context = canvas.getContext('2d')
          if (!context) throw new Error('Canvas texture context is unavailable')
          const base = kind === 'wood' ? '#b4a18a' : kind === 'fabric' ? '#d0ccc2' : kind === 'floor' ? '#b4aa9a' : '#e1ddd4'
          context.fillStyle = base
          context.fillRect(0, 0, 512, 512)
          let seed = kind.split('').reduce((total, character) => total + character.charCodeAt(0), 17)
          const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
          if (kind === 'wood' || kind === 'floor') {
            for (let y = 0; y < 512; y += kind === 'floor' ? 128 : 9) {
              context.strokeStyle = kind === 'floor' ? 'rgba(57,43,31,.22)' : 'rgba(73,51,33,.10)'
              context.lineWidth = kind === 'floor' ? 3 : 1
              context.beginPath(); context.moveTo(0, y + random() * 5); context.lineTo(512, y + random() * 5); context.stroke()
              if (kind === 'wood') {
                context.strokeStyle = 'rgba(255,255,255,.12)'
                context.beginPath(); context.moveTo(0, y + 3); context.bezierCurveTo(140, y - 2, 320, y + 8, 512, y + 1); context.stroke()
              }
              if (kind === 'floor') {
                for (let x = (Math.floor(y / 128) % 2) * 128; x < 512; x += 256) {
                  context.strokeStyle = 'rgba(57,43,31,.18)'; context.beginPath(); context.moveTo(x, y); context.lineTo(x, y + 128); context.stroke()
                }
              }
            }
          } else if (kind === 'fabric') {
            for (let offset = 0; offset < 512; offset += 5) {
              context.strokeStyle = offset % 10 === 0 ? 'rgba(65,65,58,.07)' : 'rgba(255,255,255,.12)'
              context.lineWidth = 1
              context.beginPath(); context.moveTo(offset, 0); context.lineTo(offset, 512); context.stroke()
              context.beginPath(); context.moveTo(0, offset); context.lineTo(512, offset); context.stroke()
            }
          }
          for (let index = 0; index < 1700; index += 1) {
            const alpha = 0.025 + random() * 0.045
            context.fillStyle = random() > 0.5 ? `rgba(255,255,255,${alpha})` : `rgba(35,30,25,${alpha})`
            context.fillRect(random() * 512, random() * 512, 1 + random() * 2, 1 + random() * 2)
          }
          const texture = new THREE.CanvasTexture(canvas)
          texture.colorSpace = THREE.SRGBColorSpace
          texture.wrapS = THREE.RepeatWrapping
          texture.wrapT = THREE.RepeatWrapping
          texture.repeat.set(kind === 'floor' ? 2 : 1, kind === 'floor' ? 2 : 1)
          return texture
        }
        const woodTexture = makeSurfaceTexture('wood')
        const fabricTexture = makeSurfaceTexture('fabric')
        const floorTexture = makeSurfaceTexture('floor')
        const wallTexture = makeSurfaceTexture('wall')
        const materials = {
          floor: new THREE.MeshStandardMaterial({ color: palette.floor, map: floorTexture, roughness: 0.88 }),
          wall: new THREE.MeshStandardMaterial({ color: palette.wall, map: wallTexture, roughness: 0.94 }),
          trim: new THREE.MeshStandardMaterial({ color: '#e2d9c9', roughness: 0.72 }),
          darkWood: new THREE.MeshStandardMaterial({ color: '#493a30', map: woodTexture, roughness: 0.52 }),
          wood: new THREE.MeshStandardMaterial({ color: '#806b55', map: woodTexture, roughness: 0.58 }),
          fabric: new THREE.MeshStandardMaterial({ color: palette.fabric, map: fabricTexture, roughness: 0.96 }),
          accent: new THREE.MeshStandardMaterial({ color: palette.accent, map: fabricTexture, roughness: 0.91 }),
          linen: new THREE.MeshStandardMaterial({ color: '#e7dfd2', map: fabricTexture, roughness: 0.98 }),
          metal: new THREE.MeshStandardMaterial({ color: '#9b8768', metalness: 0.72, roughness: 0.3 }),
          glass: new THREE.MeshPhysicalMaterial({ color: '#9ab2b4', roughness: 0.12, metalness: 0.08, transparent: true, opacity: 0.34, transmission: 0.35 }),
        }

        const addBox = (parent: THREE.Object3D, size: [number, number, number], position: [number, number, number], material: THREE.Material) => {
          const geometry = new THREE.BoxGeometry(...size)
          const mesh = new THREE.Mesh(geometry, material)
          mesh.position.set(...position)
          mesh.castShadow = true
          mesh.receiveShadow = true
          parent.add(mesh)
          return mesh
        }
        const addSphere = (parent: THREE.Object3D, radius: number, position: [number, number, number], material: THREE.Material, scale: [number, number, number] = [1, 1, 1]) => {
          const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), material)
          mesh.position.set(...position)
          mesh.scale.set(...scale)
          mesh.castShadow = true
          parent.add(mesh)
          return mesh
        }

        const room = new THREE.Group()
        scene.add(room)
        const floor = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), materials.floor)
        floor.rotation.x = -Math.PI / 2
        floor.position.y = -0.04
        floor.receiveShadow = true
        room.add(floor)
        addBox(room, [9, 3.8, 0.16], [0, 1.86, -4], materials.wall)
        addBox(room, [0.16, 3.8, 8], [-4.5, 1.86, 0], materials.wall)
        addBox(room, [9, 0.12, 0.12], [0, 0.08, -3.88], materials.trim)
        addBox(room, [0.12, 0.12, 8], [-4.38, 0.08, 0], materials.trim)

        // A large framed window and soft curtain panels establish depth without remote assets.
        addBox(room, [2.65, 1.72, 0.09], [-0.15, 2.35, -3.89], materials.darkWood)
        addBox(room, [2.42, 1.5, 0.035], [-0.15, 2.35, -3.82], materials.glass)
        addBox(room, [0.045, 1.5, 0.045], [-0.15, 2.35, -3.77], materials.trim)
        addBox(room, [2.42, 0.045, 0.045], [-0.15, 2.35, -3.77], materials.trim)
        addBox(room, [0.48, 2.2, 0.12], [-1.72, 2.05, -3.72], materials.linen)
        addBox(room, [0.48, 2.2, 0.12], [1.42, 2.05, -3.72], materials.linen)

        // Indirect room lighting; the selected preset changes the practical-light temperature.
        const daylight = manifest.lighting === 'soft-daylight'
        const night = manifest.lighting === 'cool-night'
        scene.add(new THREE.HemisphereLight(daylight ? '#e4edf0' : '#c6c4bd', '#554b42', daylight ? 1.45 : 0.92))
        const key = new THREE.DirectionalLight(daylight ? '#fff4df' : '#f5d7b0', daylight ? 2.1 : 1.45)
        key.position.set(-3.5, 6.5, 4)
        key.castShadow = renderer.shadowMap.enabled
        key.shadow.mapSize.set(1024, 1024)
        key.shadow.camera.left = -7
        key.shadow.camera.right = 7
        key.shadow.camera.top = 7
        key.shadow.camera.bottom = -7
        scene.add(key)
        const practical = new THREE.PointLight(night ? '#9eb8d7' : '#ffd5a1', night ? 0.8 : 1.35, 10, 2)
        practical.position.set(2.4, 2.5, -1.8)
        scene.add(practical)

        if (manifest.environment === 'modern-lounge') {
          addBox(room, [2.6, 0.42, 0.95], [0.4, 0.48, -1.2], materials.fabric)
          addBox(room, [2.6, 0.92, 0.28], [0.4, 1.08, -1.58], materials.fabric)
          addBox(room, [0.34, 0.74, 0.9], [-0.9, 0.85, -1.2], materials.accent)
          addBox(room, [0.34, 0.74, 0.9], [1.7, 0.85, -1.2], materials.accent)
          addBox(room, [1.45, 0.13, 0.8], [0.35, 0.22, 0.05], materials.darkWood)
          addBox(room, [1.65, 0.055, 1.05], [0.35, 0.12, 0.05], materials.wood)
          addBox(room, [1.5, 0.08, 1.15], [0.3, 0.04, 0.15], materials.accent)
        } else {
          const bedWidth = manifest.environment === 'hotel-suite' ? 2.6 : 2.35
          addBox(room, [bedWidth, 0.34, 2.55], [0.25, 0.34, -1.35], materials.darkWood)
          addBox(room, [bedWidth - 0.12, 0.24, 2.42], [0.25, 0.62, -1.35], materials.linen)
          addBox(room, [bedWidth + 0.12, 1.12, 0.16], [0.25, 0.94, -2.67], materials.wood)
          addBox(room, [0.82, 0.17, 0.48], [-0.38, 0.86, -2.12], materials.linen)
          addBox(room, [0.82, 0.17, 0.48], [0.86, 0.86, -2.12], materials.linen)
          addBox(room, [bedWidth - 0.2, 0.035, 1.05], [0.25, 0.78, -0.85], materials.fabric)
          for (const x of [-1.65, 2.15]) {
            addBox(room, [0.72, 0.64, 0.65], [x, 0.32, -2.05], materials.wood)
            addBox(room, [0.76, 0.06, 0.7], [x, 0.66, -2.05], materials.darkWood)
            const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.38, 16), materials.metal)
            lampStem.position.set(x, 0.9, -2.05)
            room.add(lampStem)
            addSphere(room, 0.2, [x, 1.18, -2.05], materials.linen, [0.82, 0.8, 0.82])
          }
        }

        // Rug, coffee table and a leafy floor plant add scale cues to every preset.
        addBox(room, [3.25, 0.035, 2.25], [0.15, 0.015, 0.85], materials.accent)
        addBox(room, [1.45, 0.14, 0.78], [0.15, 0.28, 0.8], materials.darkWood)
        addBox(room, [1.55, 0.055, 0.86], [0.15, 0.38, 0.8], materials.wood)
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.42, 24), materials.darkWood)
        pot.position.set(3.15, 0.21, -0.2)
        room.add(pot)
        addBox(room, [0.08, 1.1, 0.08], [3.15, 0.95, -0.2], materials.wood)
        for (let index = 0; index < 7; index += 1) {
          const angle = (index / 7) * Math.PI * 2
          addSphere(room, 0.24, [3.15 + Math.cos(angle) * 0.28, 1.18 + (index % 3) * 0.12, -0.2 + Math.sin(angle) * 0.22], materials.accent, [0.65, 1.2, 0.55])
        }

        camera.position.set(6.8, 4.4, 7.8)
        const target = new THREE.Vector3(0, 1.15, -0.4)
        camera.lookAt(target)
        const resize = () => {
          const width = Math.max(1, host.clientWidth)
          const height = Math.max(1, host.clientHeight)
          camera.aspect = width / height
          camera.updateProjectionMatrix()
          renderer.setSize(width, height, false)
          renderer.render(scene, camera)
        }
        let dragging = false
        let lastX = 0
        let lastY = 0
        let yaw = Math.atan2(camera.position.x - target.x, camera.position.z - target.z)
        let pitch = 0.36
        let distance = camera.position.distanceTo(target)
        const updateCamera = () => {
          const horizontal = Math.cos(pitch) * distance
          camera.position.set(target.x + Math.sin(yaw) * horizontal, target.y + Math.sin(pitch) * distance, target.z + Math.cos(yaw) * horizontal)
          camera.lookAt(target)
          renderer.render(scene, camera)
        }
        const pointerDown = (event: PointerEvent) => { dragging = true; lastX = event.clientX; lastY = event.clientY; renderer.domElement.setPointerCapture(event.pointerId) }
        const pointerMove = (event: PointerEvent) => {
          if (!dragging) return
          yaw -= (event.clientX - lastX) * 0.006
          pitch = Math.max(0.12, Math.min(0.82, pitch + (event.clientY - lastY) * 0.004))
          lastX = event.clientX; lastY = event.clientY; updateCamera()
        }
        const pointerUp = () => { dragging = false }
        const wheel = (event: WheelEvent) => { event.preventDefault(); distance = Math.max(6.5, Math.min(15, distance + event.deltaY * 0.008)); updateCamera() }
        renderer.domElement.addEventListener('pointerdown', pointerDown)
        renderer.domElement.addEventListener('pointermove', pointerMove)
        renderer.domElement.addEventListener('pointerup', pointerUp)
        renderer.domElement.addEventListener('pointercancel', pointerUp)
        renderer.domElement.addEventListener('wheel', wheel, { passive: false })
        const observer = new ResizeObserver(resize)
        observer.observe(host)
        resize()
        if (!cancelled) setStatus('ready')
        cleanup = () => {
          observer.disconnect()
          renderer.domElement.removeEventListener('pointerdown', pointerDown)
          renderer.domElement.removeEventListener('pointermove', pointerMove)
          renderer.domElement.removeEventListener('pointerup', pointerUp)
          renderer.domElement.removeEventListener('pointercancel', pointerUp)
          renderer.domElement.removeEventListener('wheel', wheel)
          scene.traverse((object) => {
            if (object instanceof THREE.Mesh) {
              object.geometry.dispose()
              const material = object.material
              const disposeMaterial = (item: THREE.Material) => {
                const textured = item as THREE.Material & { map?: THREE.Texture | null; roughnessMap?: THREE.Texture | null; normalMap?: THREE.Texture | null; metalnessMap?: THREE.Texture | null; aoMap?: THREE.Texture | null; emissiveMap?: THREE.Texture | null }
                textured.map?.dispose()
                textured.roughnessMap?.dispose()
                textured.normalMap?.dispose()
                textured.metalnessMap?.dispose()
                textured.aoMap?.dispose()
                textured.emissiveMap?.dispose()
                item.dispose()
              }
              if (Array.isArray(material)) material.forEach(disposeMaterial)
              else disposeMaterial(material)
            }
          })
          renderer.dispose()
          renderer.domElement.remove()
        }
      } catch {
        if (!cancelled) setStatus('fallback')
      }
    }).catch(() => { if (!cancelled) setStatus('fallback') })

    return () => { cancelled = true; cleanup?.() }
  }, [manifest.environment, manifest.lighting, manifest.quality])

  return (
    <div className="cr-realistic-scene-wrap">
      <div className="cr-realistic-scene-meta"><span>REALISTIC ENVIRONMENT PREVIEW</span><span>{status === 'ready' ? 'DRAG TO LOOK · SCROLL TO ZOOM' : status === 'loading' ? 'PREPARING SCENE…' : '2D PREVIEW FALLBACK'}</span></div>
      <div className="cr-realistic-scene-viewport" ref={hostRef} role="img" aria-label={`Three-dimensional ${manifest.environment.replaceAll('-', ' ')} environment`}>
        {status !== 'ready' ? <div className="cr-realistic-scene-fallback"><span>{manifest.environment.replaceAll('-', ' ')}</span><small>{status === 'fallback' ? '3D rendering is unavailable on this device. The conversation remains available.' : 'Loading environment…'}</small></div> : null}
      </div>
    </div>
  )
}
