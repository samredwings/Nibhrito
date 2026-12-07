import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const runtimeRoot = 'public/carnal-roulette'
const html = readFileSync(`${runtimeRoot}/index.html`, 'utf8')
const styles = readFileSync(`${runtimeRoot}/css/main.css`, 'utf8')
const stage = readFileSync('src/features/scene/CarnalRouletteStage.tsx', 'utf8')
const runtimeJavaScript = readdirSync(`${runtimeRoot}/js`)
  .filter((file) => file.endsWith('.js'))
  .map((file) => readFileSync(`${runtimeRoot}/js/${file}`, 'utf8'))
  .join('\n')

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
  })
})
