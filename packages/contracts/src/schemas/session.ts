import { z } from 'zod'

export const SessionCreateSchema = z.object({
  title: z.string().min(1).max(300),
  mode: z.enum(['CHARACTER_FIRST', 'STORY_FIRST', 'ENSEMBLE_FIRST']),
  language: z.string().max(10).default('en'),
  // A session without characters cannot be chatted with, so the cast is
  // required at creation time rather than patched in afterwards.
  characterIds: z.array(z.string().uuid()).min(1).max(8).refine(
    (ids) => new Set(ids).size === ids.length,
    { message: 'A character can only be attached once to a session.' },
  ),
  characterDisplayNames: z.array(z.string().trim().min(1).max(120)).optional(),
  userCharacterId: z.string().uuid().optional(),
  userCharacterName: z.string().trim().min(1).max(120).optional(),
}).superRefine((input, context) => {
  if (input.characterDisplayNames && input.characterDisplayNames.length !== input.characterIds.length) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['characterDisplayNames'], message: 'Display names must align with the selected character ids.' })
  }
  if (input.userCharacterName && !input.userCharacterId) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['userCharacterName'], message: 'A user character id is required when a story display name is supplied.' })
  }
})

export const SessionUpdateSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  status: z.enum(['ACTIVE', 'ARCHIVED', 'PAUSED']).optional(),
  language: z.string().max(10).optional(),
})

export const ParticipantCreateSchema = z.object({
  characterId: z.string().uuid(),
  displayName: z.string().trim().min(1).max(120).optional(),
  knowledgeScope: z.enum(['ALL', 'SESSION_ONLY']).default('ALL'),
})

export type SessionCreatePayload = z.infer<typeof SessionCreateSchema>
export type SessionUpdatePayload = z.infer<typeof SessionUpdateSchema>
export type ParticipantCreateInput = z.infer<typeof ParticipantCreateSchema>
