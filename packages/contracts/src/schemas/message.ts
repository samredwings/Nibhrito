import { z } from 'zod'

export const SendMessageSchema = z.object({
  sessionId: z.string().uuid(),
  participantId: z.string().uuid().optional(),
  providerId: z.string().uuid().optional(),
  content: z.string().trim().min(1).max(20000),
  intensity: z.number().int().min(1).max(10).default(5),
})

export type SendMessagePayload = z.infer<typeof SendMessageSchema>