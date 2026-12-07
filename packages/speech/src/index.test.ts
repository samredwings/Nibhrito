import { describe, expect, it, vi } from 'vitest'
import {
  AudioReactiveAvatarEngine,
  BrowserSTTDriver,
  BrowserTTSDriver,
} from './index'

describe('browser speech drivers', () => {
  it('reports speech recognition as unsupported during server-side rendering', () => {
    vi.stubGlobal('window', undefined)
    try {
      expect(new BrowserSTTDriver().isSupported()).toBe(false)
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('completes speech synthesis immediately when browser APIs are unavailable', () => {
    vi.stubGlobal('window', undefined)
    try {
      const onEnd = vi.fn()
      new BrowserTTSDriver().speak('Hello', { language: 'bn-BD' }, onEnd)
      expect(onEnd).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  it('clamps audio amplitude into the avatar mouth-open range', () => {
    const engine = new AudioReactiveAvatarEngine()
    expect(engine.computeFrame(-1).mouthOpen).toBe(0)
    expect(engine.computeFrame(0.25).mouthOpen).toBeCloseTo(0.45)
    expect(engine.computeFrame(2).mouthOpen).toBe(1)
  })
})
