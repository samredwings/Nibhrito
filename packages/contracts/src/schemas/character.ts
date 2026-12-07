import { z } from 'zod'

const characterTags = z.array(z.string().trim().min(1).max(40)).max(12).default([])
const portraitUrl = z.union([
  z.string().url().max(2048).refine((value) => /^https?:\/\//i.test(value)),
  z.string().max(1_200_000).regex(/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i),
]).nullable().optional()

export const CharacterCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  title: z.string().trim().max(120).optional(),
  description: z.string().max(1000).optional(),
  age: z.number().int().min(18).max(150).optional(),
  gender: z.string().max(50).optional(),
  pronouns: z.string().max(40).optional(),
  species: z.string().max(80).optional(),
  occupation: z.string().max(120).optional(),
  appearance: z.string().max(4000).optional(),
  personality: z.string().max(5000).optional(),
  backstory: z.string().max(20000).optional(),
  scenario: z.string().max(6000).optional(),
  greeting: z.string().max(3000).optional(),
  exampleDialogue: z.string().max(5000).optional(),
  keyMemories: z.string().max(4000).optional(),
  tags: characterTags,
  portraitUrl,
  voiceStyle: z.string().max(200).optional(),
  roleplayInstructions: z.string().max(10000).optional(),
  language: z.string().max(10).default('en'),
  isTemplate: z.boolean().default(false),
})

export const CharacterUpdateSchema = CharacterCreateSchema.partial()

export type CharacterCreateSchema = z.infer<typeof CharacterCreateSchema>
export type CharacterUpdateSchema = z.infer<typeof CharacterUpdateSchema>
