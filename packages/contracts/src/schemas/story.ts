import { z } from 'zod'

// Keep imported material bounded before it is interpolated into an LLM prompt.
// 8k characters is roughly a 2k-token ceiling for typical prose and leaves
// room for system instructions and the model's structured response.
export const STORY_SOURCE_CHARACTER_LIMIT = 8_000

export const StoryCastPreviewSchema = z.discriminatedUnion('mode', [
  z.object({
    mode: z.literal('IMPORT'),
    title: z.string().min(1).max(300),
    storyText: z.string().trim().min(1).max(STORY_SOURCE_CHARACTER_LIMIT),
    language: z.string().max(10).default('en'),
    allowExternalProcessing: z.boolean().default(false),
  }),
  z.object({
    mode: z.literal('GENERATE'),
    title: z.string().min(1).max(300),
    genre: z.string().max(100).default('Fantasy'),
    setting: z.string().max(500).optional(),
    tone: z.string().max(300).optional(),
    premise: z.string().max(4000).optional(),
    narration: z.string().max(100).default('Third person'),
    language: z.string().max(10).default('en'),
    allowExternalProcessing: z.boolean().default(false),
  }),
])

export type StoryCastPreviewInput = z.infer<typeof StoryCastPreviewSchema>
