import type { AppErrorCode, MessageRole, ReplyMeta } from './chat'
import type { CorpusChunk } from './corpus'

export interface Message {
  id: string
  sessionId: string
  participantId?: string | null
  role: MessageRole
  content: string
  provider?: string | null
  model?: string | null
  latencyMs?: number | null
  createdAt: Date
}

export interface SendMessageInput {
  sessionId: string
  participantId?: string
  providerId?: string
  allowExternalProcessing?: boolean
  content: string
  intensity?: number
  corpusChunks?: Array<Pick<CorpusChunk, 'id' | 'content'>>
}

export interface SendMessageResult {
  userMessage: Message
  assistantMessage?: Message
  error?: {
    code: AppErrorCode
    retryable: boolean
    message: string
  }
  meta?: ReplyMeta
}