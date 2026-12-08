import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const runtimeRoot = 'public/carnal-roulette'
const html = readFileSync(runtimeRoot + '/index.html', 'utf8')
const styles = readFileSync(runtimeRoot + '/css/main.css', 'utf8')
const stage = readFileSync('src/features/scene/CarnalRouletteStage.tsx', 'utf8')
const sources = Object.fromEntries(readdirSync(runtimeRoot + '/js')
  .filter((file) => file.endsWith('.js'))
  .map((file) => [file, readFileSync(runtimeRoot + '/js/' + file, 'utf8')]))
const runtimeJavaScript = Object.values(sources).join('\n')
const gameLogic = sources['game-logic.js']
const povScene = sources['pov-scene.js']
const app = sources['app.js']
const assetLoader = sources['asset-loader.js']
const adapter = sources['legacy-runtime-adapter.js']
const filterSource = sources['kink-filter.js']
const recorder = sources['recorder.js']

describe('screen-only Carnal Roulette POV runtime', () => {
  it('ships no WebXR session API, renderer XR handlers, or tracked controllers', () => {
    expect(runtimeJavaScript).not.toMatch(/navigator\.xr|requestSession\s*\(|renderer\.xr|VRButton|XRController|XRHand|immersive-vr|WebXR/i)
  })

  it('exposes only POV-named scene controls and screen interaction UI', () => {
    expect(html).toContain('pov-scene.js')
    expect(html).toContain('pov-overlay')
    expect(html).toContain('pov-container')
    expect(html).toContain('btn-start-pov')
    expect(html).not.toMatch(/\bVR\b|vr-overlay|vr-container|btn-enter-vr|btn-exit-vr/i)
    expect(styles).not.toMatch(/\.vr-overlay|\.vr-hud|\.vr-controls-panel|#vr-container|\.btn-vr/i)
  })

  it('does not grant the embedded scene XR tracking or presentation permissions', () => {
    expect(stage).not.toContain('xr-spatial-tracking')
    expect(stage).not.toContain('allow-presentation')
    expect(stage).toContain('allow="fullscreen"')
    expect(stage).toContain("event.origin !== 'null'")
  })

  it('loads the pinned local Three.js build and its matching classic GLTF loader', () => {
    const scriptSources = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1])
    expect(scriptSources).toContain('vendor/three.min.js')
    expect(scriptSources).toContain('vendor/GLTFLoader.js')
    expect(existsSync(runtimeRoot + '/vendor/THREEJS-LICENSE.txt')).toBe(true)
    expect(scriptSources.every((src) => !/^https?:\/\//i.test(src))).toBe(true)
    expect(html).not.toContain('js/story-asset-pipeline.js')
    expect(assetLoader).toContain('new THREE.GLTFLoader()')
    expect(assetLoader).not.toContain('cdn.jsdelivr.net')
    expect(povScene).toContain('renderer.outputEncoding = THREE.sRGBEncoding')
    expect(adapter).toContain('texture.encoding = THREE.sRGBEncoding')
  })

  it('advances the round clock once per elapsed second and resets each round', () => {
    expect(povScene).toContain('this.tickAccumulator += Math.max(0, delta || 0)')
    expect(povScene).toContain('while (this.tickAccumulator >= 1)')
    const scheduled: Array<() => void> = []
    const sandbox = {
      window: {},
      console,
      Math,
      setTimeout: (callback: () => void) => { scheduled.push(callback); return scheduled.length },
      clearTimeout: () => {},
    }
    runInNewContext(gameLogic, sandbox)
    const logic = runInNewContext('GameLogic', sandbox)
    logic.init({ roundDuration: 3, intensityLevel: 5 })
    logic.start()
    for (let second = 0; second < 179; second += 1) logic.tick()
    expect(logic.current.timer).toBe(179)
    expect(logic.current.phase).not.toBe('climax')
    logic.tick()
    expect(logic.current.phase).toBe('climax')
    expect(scheduled).toHaveLength(1)
    scheduled.shift()?.()
    scheduled.shift()?.()
    expect(logic.current.round).toBe(2)
    expect(logic.current.timer).toBe(0)
    expect(logic.current.phase).toBe('anticipation')
    logic.tick()
    expect(logic.current.timer).toBe(1)
    expect(logic.current.phase).toBe('anticipation')
  })

  it('authenticates runtime messages by parent window identity and applies the Nibhrito cast', () => {
    expect(app).toContain('if (event.source !== window.parent) return;')
    expect(app).not.toContain('event.origin !== window.location.origin')
    expect(app).toContain('AssetPipeline?.applyNibhritoCharacters?.(window.__nibhritoCharacters)')
    expect(adapter).toContain('applyNibhritoCharacters(characters)')
    expect(adapter).toContain('sourceCharacter?.visualProfile?.portraitUrl')
    expect(adapter).toContain('runtimePartner?.name')
    expect(povScene).toContain("name.textContent = String(partner.name || 'Partner')")
    expect(povScene).not.toContain('container.innerHTML = GameLogic.partners')
  })

  it('fails closed for acts outside the vanilla allowlist or their explicit opt-ins', () => {
    const sandbox = {
      window: {},
      module: { exports: {} as { filterKinkActs: (actions: string[], enabledKinks?: string[], partnerCount?: number) => string[] } },
    }
    runInNewContext(filterSource, sandbox)
    const filter = sandbox.module.exports.filterKinkActs
    const actions = [
      'MISSIONARY • EYE CONTACT',
      'RIMMING • ASS TONGUE DRILL',
      'BONDAGE • TIED SPREAD EAGLE',
      'WATERSPORTS • GOLDEN SHOWER',
      'UNREVIEWED NEW ACT',
    ]
    const bondageOnly = filter(actions, ['bondage'], 1)
    expect(bondageOnly).toContain('MISSIONARY • EYE CONTACT')
    expect(bondageOnly).toContain('BONDAGE • TIED SPREAD EAGLE')
    expect(bondageOnly).not.toContain('RIMMING • ASS TONGUE DRILL')
    expect(bondageOnly).not.toContain('WATERSPORTS • GOLDEN SHOWER')
    expect(bondageOnly).not.toContain('UNREVIEWED NEW ACT')
    expect(filter(actions, ['anal'], 1)).toContain('RIMMING • ASS TONGUE DRILL')
    expect(filter(['FISTING • FIST DEEP INSIDE'], ['bdsm'], 1)).toEqual([])
    expect(filter(['FISTING • FIST DEEP INSIDE'], ['anal', 'bdsm'], 1)).toContain('FISTING • FIST DEEP INSIDE')
  })

  it('delays recording URL revocation and does not report an unconfirmed save', () => {
    expect(recorder).toMatch(/setTimeout\(\(\) => URL\.revokeObjectURL\(url\), 30_000\)/)
    expect(recorder).toContain('Download requested:')
    expect(recorder).not.toContain('✅ Saved:')
  })

  it('keeps script sources local, removes the unsafe shipped pentest harness, and resolves static DOM IDs', () => {
    const scriptSources = [...html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["'][^>]*>/gi)].map((match) => match[1])
    expect(scriptSources.every((src) => !/^https?:\/\//i.test(src))).toBe(true)
    expect(existsSync(runtimeRoot + '/tests/automated-test-script.js')).toBe(false)
    expect(existsSync(runtimeRoot + '/js/story-asset-pipeline.js')).toBe(false)
    // Only scripts actually loaded by index.html participate in the DOM contract.
    // The runtime also intentionally creates transient style/dialogue nodes at runtime.
    const loadedSources = scriptSources
      .filter((src) => src.startsWith('js/'))
      .map((src) => sources[src.slice(3)] || '')
      .join('\\n')
    const ids = new Set([...html.matchAll(/\bid=["']([^"']+)["']/g)].map((match) => match[1]))
    const generatedIds = new Set([...loadedSources.matchAll(/\.id\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]))
    const references = [...loadedSources.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/g)].map((match) => match[1])
    const missing = [...new Set(references.filter((id) => !ids.has(id) && !generatedIds.has(id)))].sort()
    expect(missing).toEqual([])
  })
})
