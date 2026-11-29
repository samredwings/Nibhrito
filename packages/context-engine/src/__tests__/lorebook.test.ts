import { describe, expect, it } from 'vitest'
import { triggerLorebook } from '../lorebook'
import type { LorebookEntry } from '@nibhrito/contracts'

function lore(id: string, keywords: string, content: string, priority = 5): LorebookEntry {
  return {
    id,
    keywords,
    content,
    priority,
    scope: 'GLOBAL',
    isEnabled: true,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  }
}

describe('triggerLorebook', () => {
  it('matches keywords across recent message content', () => {
    const result = triggerLorebook(
      [lore('one', 'moon', 'Moonlight reveals the path.')],
      [
        { role: 'USER', content: 'We crossed the bridge.' },
        { role: 'ASSISTANT', content: 'The moon rose above the trees.' },
      ]
    )

    expect(result.map((item) => item.entry.id)).toEqual(['one'])
    expect(result[0].matchedKeywords).toEqual(['moon'])
  })

  it('supports substring and full-word matching', () => {
    const entry = lore('cat', 'cat', 'A cat watches the road.')

    expect(triggerLorebook([entry], [{ role: 'USER', content: 'The catapult is ready.' }])).toHaveLength(1)
    expect(triggerLorebook(
      [entry],
      [{ role: 'USER', content: 'The catapult is ready.' }],
      { matchMode: 'full-word' }
    )).toHaveLength(0)
    expect(triggerLorebook(
      [entry],
      [{ role: 'USER', content: 'A cat waits.' }],
      { matchMode: 'full-word' }
    )).toHaveLength(1)
  })

  it('orders matches by priority and honours priority decorators', () => {
    const entries = [
      lore('low', 'gate', 'The old gate.', 2),
      lore('high', 'gate', '{{priority::9}}A guarded gate.', 3),
    ]

    expect(triggerLorebook(entries, [{ role: 'USER', content: 'Open the gate.' }]).map((item) => item.entry.id))
      .toEqual(['high', 'low'])
  })

  it('returns depth and slot injection positions parsed from decorators', () => {
    const depthEntry = lore('depth', 'door', '{{depth::2}}A door in the wall.')
    const slotEntry = lore('scene', 'hall', '{{position::SCENE_STATE}}A long hall.')

    const results = triggerLorebook(
      [depthEntry, slotEntry],
      [{ role: 'USER', content: 'We found a door in the hall.' }]
    )

    expect(results[0].injectionPosition).toEqual({
      kind: 'depth',
      depth: 2,
      from: 'end',
      placement: 'after',
    })
    expect(results[1].injectionPosition).toEqual({ kind: 'slot', slot: 'SCENE_STATE' })
    expect(results.map((item) => item.content)).toEqual(['A door in the wall.', 'A long hall.'])
  })

  it('allows a triggered entry to activate another entry recursively', () => {
    const entries = [
      lore('first', 'key', '{{recursive}}The silver key opens the cellar.'),
      lore('second', 'cellar', 'The cellar contains an old map.'),
    ]

    const results = triggerLorebook(entries, [{ role: 'USER', content: 'I found a key.' }])

    expect(results.map((item) => item.entry.id)).toEqual(['first', 'second'])
    expect(results.find((item) => item.entry.id === 'second')?.activationSource).toBe('lorebook')
    expect(results.find((item) => item.entry.id === 'second')?.recursiveDepth).toBe(1)
  })

  it('supports simple conditional activation decorators', () => {
    const entry = lore('conditional', 'star', '{{activate_only_after::10}}A distant star.')
    expect(triggerLorebook([entry], [{ role: 'USER', content: 'A star appears.' }], { messageCount: 8 })).toHaveLength(0)
    expect(triggerLorebook([entry], [{ role: 'USER', content: 'A star appears.' }], { messageCount: 10 })).toHaveLength(1)
  })
})
