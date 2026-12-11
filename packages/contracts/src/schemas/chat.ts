import { z } from 'zod'
import { SendMessageSchema } from './message'

// The client-facing input uses the API message contract so provider selection,
// external-processing consent, corpus bounds and message limits cannot drift.
// Only the client default differs: omitted intensity becomes the standard 5.
export const SendMessageInputSchema = SendMessageSchema.safeExtend({
  intensity: z.number().int().min(1).max(10).default(5),
})

export type SendMessagePayload = z.infer<typeof SendMessageInputSchema>
