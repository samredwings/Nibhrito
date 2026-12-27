import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const preview = readFileSync('src/features/scene/RealisticScenePreview.tsx', 'utf8')
const stage = readFileSync('src/features/scene/CarnalRouletteStage.tsx', 'utf8')
const packagedCarnalCss = readFileSync('public/carnal-roulette/css/main.css', 'utf8')
const packagedCarnalHtml = readFileSync('public/carnal-roulette/index.html', 'utf8')

describe('realistic scene preview integration', () => {
  it('lazy-loads the existing Three.js dependency only after the client component mounts', () => {
    expect(preview).toContain("import('three')")
    expect(preview).not.toContain('https://cdnjs.cloudflare.com')
    expect(preview).toContain("'use client'")
  })

  it('keeps the renderer environment-only and does not execute dataset HTML or remote asset URLs', () => {
    expect(preview).toContain('manifest.environment')
    expect(preview).toContain('manifest.lighting')
    expect(preview).not.toContain('innerHTML')
    expect(preview).not.toContain('GLTFLoader')
  })

  it('disposes the renderer, geometries, materials and resize observer on unmount', () => {
    expect(preview).toContain('observer.disconnect()')
    expect(preview).toContain('object.geometry.dispose()')
    expect(preview).toContain('item.dispose()')
    expect(preview).toContain('renderer.dispose()')
    expect(preview).toContain('textured.map?.dispose()')
    expect(preview).toContain('new THREE.CanvasTexture(canvas)')
    expect(preview).toContain('host.appendChild(renderer.domElement)')
    expect(preview).not.toContain('host.replaceChildren(renderer.domElement)')
  })

  it('uses an adaptive shadow budget and exposes a readable fallback if WebGL is unavailable', () => {
    expect(preview).toContain("window.matchMedia('(min-width: 760px)')")
    expect(preview).toContain("setStatus('fallback')")
    expect(preview).toContain('The conversation remains available.')
  })

  it('keeps the legacy runtime free of age and likeness-consent launch gates while retaining its participant-count guard', () => {
    expect(stage).toContain('<RealisticScenePreview manifest={sceneManifest} />')
    expect(stage).toContain('buildLegacyCarnalRouletteUrl')
    expect(stage).toContain('const canLaunch = runtimeUrl !== null')
    expect(stage).toContain('runtimeUrl === null')
    expect(stage).toContain('iframe')
    expect(stage).not.toContain('canLaunchLegacyCarnalRoulette')
    expect(stage).not.toContain('likenessConsentConfirmed')
    expect(stage).not.toContain('adultCastEligible')
  })

  it('keeps the packaged legacy runtime self-contained', () => {
    expect(packagedCarnalCss).not.toContain('fonts.googleapis.com')
    expect(packagedCarnalCss).not.toContain('@import')
    expect(packagedCarnalHtml).not.toContain('cdnjs.cloudflare.com')
    expect(packagedCarnalHtml).not.toContain('cdn.jsdelivr.net')
  })
})
