import { describe, expect, it } from 'vitest'
import {
  createSceneManifest,
  parseSceneManifest,
  type SceneManifest,
} from './scene-manifest'

const validManifest: SceneManifest = {
  version: 1,
  id: 'session-scene',
  environment: 'modern-bedroom',
  camera: 'cinematic',
  lighting: 'warm-evening',
  quality: 'auto',
  props: [
    { assetId: 'bed', position: [0, 0, -1], rotation: [0, 0, 0] },
    { assetId: 'lamp', position: [-1.2, 0, -0.8], rotation: [0, 0, 0] },
  ],
  characters: [
    { characterId: 'character-1', position: [0.5, 0, 0.2] },
  ],
}

describe('scene manifest contract', () => {
  it('accepts a bounded scene description using known environment and asset identifiers', () => {
    expect(parseSceneManifest(validManifest)).toEqual(validManifest)
  })

  it('rejects remote URLs and traversal-like strings in asset identifiers', () => {
    expect(() => parseSceneManifest({ ...validManifest, props: [{ assetId: 'https://evil.example/model.glb', position: [0, 0, 0] }] })).toThrow()
    expect(() => parseSceneManifest({ ...validManifest, characters: [{ characterId: '../private/profile', position: [0, 0, 0] }] })).toThrow()
  })

  it('rejects unknown environments, unsupported schema versions and unbounded coordinates', () => {
    expect(() => parseSceneManifest({ ...validManifest, environment: 'arbitrary-html' })).toThrow()
    expect(() => parseSceneManifest({ ...validManifest, version: 99 })).toThrow()
    expect(() => parseSceneManifest({ ...validManifest, props: [{ assetId: 'bed', position: [1000, 0, 0] }] })).toThrow()
  })

  it('caps scene complexity to protect mobile rendering budgets', () => {
    expect(() => parseSceneManifest({
      ...validManifest,
      props: Array.from({ length: 65 }, () => ({ assetId: 'lamp', position: [0, 0, 0] })),
    })).toThrow()
    expect(() => parseSceneManifest({
      ...validManifest,
      characters: Array.from({ length: 6 }, (_, index) => ({ characterId: `character-${index}`, position: [0, 0, 0] })),
    })).toThrow()
  })

  it('creates a valid default manifest for the selected environment', () => {
    expect(createSceneManifest('modern-lounge')).toMatchObject({
      version: 1,
      environment: 'modern-lounge',
      camera: 'cinematic',
      lighting: 'warm-evening',
      quality: 'auto',
    })
  })
})
