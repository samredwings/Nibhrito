import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it } from 'vitest'

const root = 'public/carnal-roulette'
const bridgeSource = readFileSync(root + '/js/plugin-interface.js', 'utf8')
const gameLogicSource = readFileSync(root + '/js/game-logic.js', 'utf8')
const appSource = readFileSync(root + '/js/app.js', 'utf8')
const indexHtml = readFileSync(root + '/index.html', 'utf8')
const hostSource = readFileSync('src/features/scene/CarnalRouletteStage.tsx', 'utf8')

describe('Carnal Roulette Nibhrito RPC bridge', () => {
  it('loads the RPC client and uses a strict parent-window identity check', () => {
    expect(indexHtml).toContain('js/plugin-interface.js')
    expect(indexHtml).not.toContain('js/plugin-api.js')
    expect(bridgeSource).toContain('event.source !== window.parent')
    expect(bridgeSource).not.toContain('event.origin')
    expect(bridgeSource).toContain("window.parent.postMessage({")
    expect(hostSource).toContain("message.method === 'triggerNarrativeEvent'")
    expect(hostSource).toContain("onRuntimeEvent(eventType as RuntimeNarrativeEvent")
  })

  it('round-trips narrative event RPC only with the actual parent window', async () => {
    const listeners = new Map<string, (event: unknown) => void>()
    const outgoing: Array<{ message: Record<string, unknown>; targetOrigin: string }> = []
    const parent = {
      postMessage(message: Record<string, unknown>, targetOrigin: string) {
        outgoing.push({ message, targetOrigin })
      },
    }
    const window = {
      parent,
      addEventListener(name: string, listener: (event: unknown) => void) { listeners.set(name, listener) },
      removeEventListener(name: string) { listeners.delete(name) },
    }
    runInNewContext(bridgeSource, { window, setTimeout, clearTimeout, Map, Set, Number, Promise, Error })
    const plugin = (window as unknown as { PluginInterface: {
      triggerNarrativeEvent: (eventType: string, data: Record<string, unknown>) => Promise<unknown>
    } }).PluginInterface

    const pending = plugin.triggerNarrativeEvent('character-mood-change', {
      characterId: 'character-1',
      mood: 'confident',
    })
    expect(outgoing).toHaveLength(1)
    expect(outgoing[0].targetOrigin).toBe('*')
    expect(outgoing[0].message).toMatchObject({
      type: 'carnal-roulette-rpc',
      version: '2.1',
      method: 'triggerNarrativeEvent',
      params: {
        eventType: 'character-mood-change',
        data: { characterId: 'character-1', mood: 'confident' },
      },
    })

    const response = {
      type: 'carnal-roulette-rpc-response',
      version: '2.1',
      id: outgoing[0].message.id,
      result: { id: 'event-1' },
    }
    const receive = listeners.get('message')
    receive?.({ source: {}, data: response })
    receive?.({ source: parent, data: response })
    await expect(pending).resolves.toEqual({ id: 'event-1' })
  })

  it('sends persisted mood changes only for mapped Nibhrito characters', () => {
    expect(gameLogicSource).toContain('sourceCharacterId: p.sourceCharacterId || null')
    expect(gameLogicSource).toContain('moodChanged: moodChanges.has(p)')
    expect(appSource).toContain("GameLogic.on('action-applied'")
    expect(appSource).toContain("triggerNarrativeEvent('character-mood-change'")
    expect(appSource).toContain('if (!partner.moodChanged || typeof partner.sourceCharacterId !== \'string\') continue')
  })

  it('does not let the runtime send unsupported narrative event types', async () => {
    const listeners = new Map<string, (event: unknown) => void>()
    const parent = { postMessage() { throw new Error('must not post an unsupported event') } }
    const window = {
      parent,
      addEventListener(name: string, listener: (event: unknown) => void) { listeners.set(name, listener) },
      removeEventListener(name: string) { listeners.delete(name) },
    }
    runInNewContext(bridgeSource, { window, setTimeout, clearTimeout, Map, Set, Number, Promise, Error })
    const plugin = (window as unknown as { PluginInterface: { triggerNarrativeEvent: (eventType: string, data: Record<string, unknown>) => Promise<unknown> } }).PluginInterface
    await expect(plugin.triggerNarrativeEvent('arbitrary-command', {})).rejects.toThrow('Unsupported narrative event type.')
  })
})
