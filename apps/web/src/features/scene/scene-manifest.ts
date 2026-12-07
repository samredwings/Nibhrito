import { z } from 'zod'

export const SCENE_ENVIRONMENTS = ['modern-bedroom', 'modern-lounge', 'hotel-suite'] as const
export type SceneEnvironment = (typeof SCENE_ENVIRONMENTS)[number]

const safeId = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/i, 'Use a stable asset identifier, not a URL or path')
const coordinate = z.number().finite().min(-12).max(12)
const vector3 = z.tuple([coordinate, coordinate, coordinate])

export const sceneManifestSchema = z.object({
  version: z.literal(1),
  id: safeId,
  environment: z.enum(SCENE_ENVIRONMENTS),
  camera: z.enum(['cinematic', 'orbit', 'first-person']),
  lighting: z.enum(['warm-evening', 'soft-daylight', 'cool-night']),
  quality: z.enum(['auto', 'balanced', 'high']),
  props: z.array(z.object({
    assetId: z.enum(['bed', 'sofa', 'table', 'lamp', 'plant', 'rug', 'bookshelf', 'window']),
    position: vector3,
    rotation: vector3.optional(),
  }).strict()).max(64),
  characters: z.array(z.object({
    characterId: safeId,
    modelId: safeId.optional(),
    position: vector3,
  }).strict()).max(4),
}).strict()

export type SceneManifest = z.infer<typeof sceneManifestSchema>

export function parseSceneManifest(input: unknown): SceneManifest {
  return sceneManifestSchema.parse(input)
}

export function createSceneManifest(environment: SceneEnvironment = 'modern-bedroom'): SceneManifest {
  return {
    version: 1,
    id: 'session-scene',
    environment,
    camera: 'cinematic',
    lighting: 'warm-evening',
    quality: 'auto',
    props: [],
    characters: [],
  }
}
