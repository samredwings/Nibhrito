import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const runtimeApp = readFileSync('public/carnal-roulette/js/app.js', 'utf8')
const runtimeAdapter = readFileSync('public/carnal-roulette/js/legacy-runtime-adapter.js', 'utf8')
const threeScene = readFileSync('public/carnal-roulette/js/vr-scene.js', 'utf8')

function createElement() {
  const listeners = new Map<string, (event?: unknown) => void>()
  return {
    dataset: {} as Record<string, string>,
    hidden: false,
    disabled: false,
    value: '',
    textContent: '',
    style: {} as Record<string, string>,
    classList: { add() {}, remove() {}, toggle() {} },
    addEventListener(name: string, listener: (event?: unknown) => void) { listeners.set(name, listener) },
    setAttribute() {},
    querySelector() { return createElement() },
    replaceChildren() {},
    click(name: string) { listeners.get(name)?.() },
  }
}

async function bootRuntime(characterCount: number) {
  const countButtons = Array.from({ length: 4 }, (_, index) => {
    const button = createElement()
    button.dataset.count = String(index + 1)
    return button
  })
  const slots = Array.from({ length: 4 }, (_, index) => {
    const slot = createElement()
    slot.dataset.slot = `partner${index + 1}`
    return slot
  })
  const elements = new Map<string, ReturnType<typeof createElement>>()
  const getElement = (id: string) => {
    if (!elements.has(id)) elements.set(id, createElement())
    return elements.get(id)!
  }
  const document = {
    body: { innerHTML: '' },
    querySelectorAll(selector: string) {
      if (selector === '.count-btn') return countButtons
      if (selector === '[data-slot^="partner"]') return slots
      return []
    },
    querySelector(selector: string) {
      const match = selector.match(/^\.count-btn\[data-count="(\d+)"\]$/)
      return match ? countButtons[Number(match[1]) - 1] : null
    },
    getElementById: getElement,
    createElement,
    createTextNode() { return {} },
  }
  const gameLogic = {
    config: { partnerCount: 1, roundDuration: 5, intensityLevel: 5, sceneType: 'bedroom', kinks: [] as string[] },
    partners: [] as Array<{ name: string; holes: Record<string, never> }>,
    init(config: Record<string, unknown>) {
      Object.assign(this.config, config)
      this.partners = []
    },
    addPartner(name: string) {
      const partner = { name, holes: {} }
      this.partners.push(partner)
      return partner
    },
    start() {},
  }
  let spawnedPartnerCount = 0
  const context = {
    URLSearchParams,
    location: { search: `?partnerCount=${characterCount}` },
    document,
    console: { log() {}, error(...args: unknown[]) { throw new Error(args.map(String).join(' ')) } },
    GameLogic: gameLogic,
    UIController: { init() {} },
    Audio: { init() {} },
    Recorder: { init() {} },
    Interaction: { init() {} },
    VRScene: { async init() { spawnedPartnerCount = gameLogic.partners.length } },
    window: {
      location: { search: `?partnerCount=${characterCount}` },
      parent: {},
      addEventListener() {},
      AssetLoader: { generateProceduralBody() { return {} } },
    } as Record<string, unknown>,
  }

  runInNewContext(runtimeAdapter, context)
  ;(context as Record<string, unknown>).AssetPipeline = (context.window as Record<string, unknown>).AssetPipeline
  ;(context as Record<string, unknown>).CharacterSystem = (context.window as Record<string, unknown>).CharacterSystem
  runInNewContext(runtimeApp, context)
  await Promise.resolve()
  await Promise.resolve()
  const pipeline = context.window.AssetPipeline as { generateAssets: () => Promise<void> }
  await pipeline.generateAssets()

  return { config: gameLogic.config, partners: gameLogic.partners, spawnedPartnerCount, generationStatus: getElement('gen-status').textContent }
}

describe('Nibhrito cast to embedded Three.js partner count', () => {
  it.each([1, 2, 3, 4])('creates and spawns exactly $0 runtime partners for $0 Nibhrito characters', async (characterCount) => {
    const runtime = await bootRuntime(characterCount)

    expect(runtime.generationStatus).toBe('Scene ready. Start the first-person POV; no VR headset is required.')
    expect(runtime.config.partnerCount).toBe(characterCount)
    expect(runtime.partners).toHaveLength(characterCount)
    expect(runtime.spawnedPartnerCount).toBe(characterCount)
    expect(runtime.partners.map((partner) => partner.name)).toEqual(
      Array.from({ length: characterCount }, (_, index) => `Partner ${index + 1}`),
    )
    expect(threeScene).toContain('i < GameLogic.partners.length')
    expect(threeScene).toContain('this.characters.push(mesh)')
  })
})
