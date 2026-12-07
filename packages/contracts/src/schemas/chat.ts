import { z } from 'zod'

export const SendMessageInputSchema = z.object({
  sessionId: z.string().uuid(),
  participantId: z.string().uuid().optional(),
  content: z.string().trim().min(1).max(20000),
  intensity: z.number().int().min(1).max(10).default(5),
  corpusChunks: z.array(z.object({
    id: z.string().trim().min(1).max(128),
    content: z.string().trim().min(1).max(500),
  })).max(8).optional(),
}).superRefine((value, context) => {
  if ((value.corpusChunks ?? []).reduce((sum, chunk) => sum + chunk.content.length, 0) > 2400) {
    context.addIssue({ code: z.ZodIssueCode.custom, path: ['corpusChunks'], message: 'Corpus context exceeds 2400 characters.' })
  }
})

export type SendMessagePayload = z.infer<typeof SendMessageInputSchema>
