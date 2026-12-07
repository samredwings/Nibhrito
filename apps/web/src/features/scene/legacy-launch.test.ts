import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'
import { buildLegacyCarnalRouletteUrl, canLaunchLegacyCarnalRoulette } from './legacy-launch'

describe('buildLegacyCarnalRouletteUrl', () => {
  it('maps two Nibhrito character profiles to two runtime partners (three people including the player)', () => {
    expect(buildLegacyCarnalRouletteUrl(5, 2)).toBe('/carnal-roulette/index.html?intensity=5&partnerCount=2')
  })

  it('preserves the supported one-to-four partner range', () => {
    expect(buildLegacyCarnalRouletteUrl(3, 1)).toBe('/carnal-roulette/index.html?intensity=3&partnerCount=1')
    expect(buildLegacyCarnalRouletteUrl(8, 4)).toBe('/carnal-roulette/index.html?intensity=8&partnerCount=4')
  })

  it('refuses an empty or oversized cast instead of silently dropping characters', () => {
    expect(buildLegacyCarnalRouletteUrl(5, 0)).toBeNull()
    expect(buildLegacyCarnalRouletteUrl(5, 5)).toBeNull()
  })
})

describe('canLaunchLegacyCarnalRoulette', () => {
  it('allows the original runtime only after adult eligibility and both explicit consent gates', () => {
    expect(canLaunchLegacyCarnalRoulette({ adultCastEligible: true, sceneConsentConfirmed: true, likenessConsentConfirmed: true })).toBe(true)
  })

  it('blocks unknown or ineligible adult cast even if both consent toggles are checked', () => {
    expect(canLaunchLegacyCarnalRoulette({ adultCastEligible: false, sceneConsentConfirmed: true, likenessConsentConfirmed: true })).toBe(false)
  })

  it('requires the persisted Nibhrito scene consent', () => {
    expect(canLaunchLegacyCarnalRoulette({ adultCastEligible: true, sceneConsentConfirmed: false, likenessConsentConfirmed: true })).toBe(false)
  })

  it('requires explicit likeness-use consent before exposing the imported asset uploader', () => {
    expect(canLaunchLegacyCarnalRoulette({ adultCastEligible: true, sceneConsentConfirmed: true, likenessConsentConfirmed: false })).toBe(false)
  })
})


describe('imported Carnal Roulette runtime baseline', () => {
  const html = readFileSync('public/carnal-roulette/index.html', 'utf8')
  const recorder = readFileSync('public/carnal-roulette/js/recorder.js', 'utf8')
  const assetLoader = readFileSync('public/carnal-roulette/js/asset-loader.js', 'utf8')
  const stage = readFileSync('src/features/scene/CarnalRouletteStage.tsx', 'utf8')
  const adapter = readFileSync('public/carnal-roulette/js/legacy-runtime-adapter.js', 'utf8')

  it('passes the actual Nibhrito character count into the legacy partner-count query parameter', () => {
    expect(stage).toContain('buildLegacyCarnalRouletteUrl(launchIntensity, participantCount)')
    expect(stage).toContain('participantCount + 1')
    expect(readFileSync('src/app/sessions/view/page.tsx', 'utf8')).toContain('participantCount={session?.participants?.length ?? 0}')
    expect(readFileSync('public/carnal-roulette/js/app.js', 'utf8')).toContain("params.get('partnerCount')")
  })

  it('keeps the supplied asset pipeline, body mapping, scene choices, multi-partner settings and POV entry', () => {
    for (const marker of ['asset-pipeline', 'body-part-panel', 'scene-type', 'partner-count-selector', 'round-duration', 'kink-toggles', 'btn-start-pov']) expect(html).toContain(marker)
  })

  it('requires self-attested adult status and all-adult likeness consent at the standalone runtime gate', () => {
    expect(html).toContain('cr-gate-adult')
    expect(html).toContain('cr-gate-consent')
    expect(html).toContain('cr-gate-enter')
  })

  it('keeps every kink opt-in unchecked by default and exposes group/exhibitionism consent controls', () => {
    const kinkInputs = html.match(/<input[^>]*data-kink=[^>]*>/g) ?? []
    expect(kinkInputs.length).toBeGreaterThanOrEqual(10)
    expect(kinkInputs.every((input) => !input.includes('checked'))).toBe(true)
    expect(html).toContain('data-kink="group-play"')
    expect(html).toContain('data-kink="exhibitionism"')
  })

  it('does not load the legacy wildcard adapters or taboo module into the embedded runtime', () => {
    expect(html).not.toContain('js/plugin-interface.js')
    expect(html).not.toContain('js/plugin-api.js')
    expect(html).not.toContain('js/taboo-roulette.js')
  })

  it('requires a separate participant-recording opt-in before canvas capture', () => {
    expect(html).toContain('record-consent')
    expect(recorder).toContain("if (!document.getElementById('record-consent')?.checked)")
  })

  it('rejects arbitrary remote image/model origins in the asset loader', () => {
    expect(assetLoader).toContain('url.origin === window.location.origin')
    expect(assetLoader).not.toContain('// Allow all (REPLACE IN PRODUCTION)')
  })
})

describe('Nibhrito runtime bridge', () => {
  const html = readFileSync('public/carnal-roulette/index.html', 'utf8')
  const stage = readFileSync('src/features/scene/CarnalRouletteStage.tsx', 'utf8')
  const adapter = readFileSync('public/carnal-roulette/js/legacy-runtime-adapter.js', 'utf8')
  const runtimeApp = readFileSync('public/carnal-roulette/js/app.js', 'utf8')

  it('embeds the original standalone runtime instead of synthesizing replacement clothed avatars', () => {
    expect(stage).toContain('buildLegacyCarnalRouletteUrl')
    expect(stage).toContain('iframe')
    expect(stage).not.toContain('CapsuleGeometry')
    expect(stage).not.toContain('createAvatar(')
  })

  it('accepts only the versioned parent intensity message from the exact same origin and parent window', () => {
    expect(runtimeApp).toContain("event.origin !== window.location.origin")
    expect(runtimeApp).toContain('event.source !== window.parent')
    expect(runtimeApp).toContain("message.namespace !== 'nibhrito-carnal-roulette'")
    expect(runtimeApp).toContain('message.intensity > 10')
  })

  it('keeps the compatibility adapter without any WebXR launch factory', () => {
    expect(html).toContain('js/legacy-runtime-adapter.js')
    expect(html).toContain('js/kink-filter.js')
    expect(adapter).not.toContain('window.VRButton')
    expect(adapter).not.toContain('requestSession')
    expect(html).not.toContain('xr-spatial-tracking')
  })
})


describe('explicit opt-in kink filter', () => {
  const source = readFileSync('public/carnal-roulette/js/kink-filter.js', 'utf8')
  const sandbox: { module: { exports: Record<string, unknown> }; window: Record<string, unknown> } = { module: { exports: {} }, window: {} }
  runInNewContext(source, sandbox)
  const filter = sandbox.module.exports.filterKinkActs as (acts: string[], kinks: string[], partnerCount?: number) => string[]
  const actionAllowed = sandbox.module.exports.kinkActionAllowed as (action: string, kinks: string[], partnerCount?: number) => boolean

  it('excludes every kink action when the user has not opted into any kink', () => {
    expect(filter(['BONDAGE', 'ANAL FISTING', 'WATERSPORTS', 'PET PLAY'], [])).toEqual([])
  })

  it('requires all relevant explicit opt-ins for combined actions', () => {
    expect(filter(['ANAL BREEDING'], ['anal'])).toEqual([])
    expect(filter(['ANAL BREEDING'], ['anal', 'cum-play'])).toEqual(['ANAL BREEDING'])
    expect(filter(['ANAL FISTING'], ['anal'])).toEqual([])
    expect(filter(['GAPING • ASSHOLE STRETCH', 'PEGGING • STRAP ON DOM'], ['anal'])).toEqual(['GAPING • ASSHOLE STRETCH', 'PEGGING • STRAP ON DOM'])
    expect(filter(['ANAL FISTING'], ['anal', 'bdsm'])).toEqual(['ANAL FISTING'])
    expect(filter(['DP ANAL + VAGINAL'], ['anal'])).toEqual([])
    expect(filter(['DP ANAL + VAGINAL'], ['anal', 'group-play'])).toEqual(['DP ANAL + VAGINAL'])
  })

  it('blocks direct action-wheel calls without explicit kink permissions', () => {
    expect(actionAllowed('choke', [])).toBe(false)
    expect(actionAllowed('choke', ['breath-play'])).toBe(true)
    expect(actionAllowed('facial', ['facials'])).toBe(false)
    expect(actionAllowed('facial', ['facials', 'cum-play'])).toBe(true)
    expect(actionAllowed('free-use', ['bdsm'])).toBe(false)
  })

  it('rejects free-use action and gates group action on multiple configured partners', () => {
    expect(filter(['FREE USE • ALWAYS AVAILABLE'], ['bdsm'])).toEqual([])
    expect(filter(['GANG BANG • MULTIPLE PARTNERS'], ['group-play'], 1)).toEqual([])
    expect(filter(['GANG BANG • MULTIPLE PARTNERS'], ['group-play'], 3)).toEqual(['GANG BANG • MULTIPLE PARTNERS'])
    expect(actionAllowed('gangbang', ['group-play'], 1)).toBe(false)
    expect(actionAllowed('gangbang', ['group-play'], 2)).toBe(true)
  })
})

describe('screen-based first-person POV runtime', () => {
  const html = readFileSync('public/carnal-roulette/index.html', 'utf8')
  const adapter = readFileSync('public/carnal-roulette/js/legacy-runtime-adapter.js', 'utf8')
  const povScene = readFileSync('public/carnal-roulette/js/pov-scene.js', 'utf8')
  const desktopControls = readFileSync('public/carnal-roulette/js/systems_interaction-controller.js', 'utf8')

  it('mounts the Three.js canvas in the full-screen POV container and exposes a screen-play entry button', () => {
    expect(adapter).toContain("await POVScene.init('pov-container')")
    expect(adapter).toContain('POVScene.enterPOV()')
    expect(html).toContain('START POV SIMULATION')
    expect(povScene).toContain('enterPOV()')
    expect(povScene).not.toMatch(/renderer\.xr|navigator\.xr|requestSession/)
    expect(html).not.toMatch(/allow-presentation|xr-spatial-tracking/)
  })

  it('updates the first-person controller on every render frame', () => {
    expect(povScene).toContain('window.InteractionController?.update(delta)')
  })

  it('creates fully initialized partner state before enabling gameplay actions', () => {
    expect(adapter).toContain('GameLogic.init({')
    expect(adapter).toContain('GameLogic.addPartner(`Partner ${GameLogic.partners.length + 1}`)')
    expect(adapter).toContain('GameLogic.start()')
    expect(adapter).not.toContain('GameLogic.partners = Array.from({ length: count }, (_, index) => ({ id: `partner-${index + 1}`, name: `Partner ${index + 1}` }))')
  })

  it('supports drag look on pointer devices, including touch screens without pointer lock', () => {
    expect(desktopControls).toContain("addEventListener('pointerdown'")
    expect(desktopControls).toContain("addEventListener('pointermove'")
    expect(desktopControls).toContain("addEventListener('pointerup'")
  })
})
