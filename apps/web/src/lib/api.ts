import type { CorpusChunk, StoryCastPreviewInput } from '@nibhrito/contracts'
import { getApiBaseUrl } from './api-config'

function apiUrl(path: string): string {
  return `${getApiBaseUrl()}${path}`
}

let localPin: string | null = null

/** The PIN is kept in memory only; a page reload requires re-authentication. */
export function setLocalPin(pin: string): void {
  localPin = pin
}

export function clearLocalPin(): void {
  localPin = null
}

/** Use this for the few API calls that intentionally use fetch directly. */
export function getLocalAuthHeaders(): Record<string, string> {
  return localPin ? { 'X-Local-PIN': localPin } : {}
}

function requestHeaders(json = false): Record<string, string> {
  return {
    ...(json ? { 'content-type': 'application/json' } : {}),
    ...getLocalAuthHeaders(),
  }
}

export class ApiError extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string) {
    super(message)
    this.name = 'ApiError'
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(apiUrl(path), {
    ...init,
    headers: { ...requestHeaders(init.body !== undefined), ...(init.headers as Record<string, string> | undefined) },
    cache: 'no-store',
  })
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: string; message?: string }
    throw new ApiError(response.status, body.error ?? 'UNKNOWN', body.message ?? response.statusText)
  }
  if (response.status === 204) return undefined as T
  const payload = await response.json() as { data?: T } & T
  return (payload.data ?? payload) as T
}

export interface CharacterSummary {
  id: string
  name: string
  title?: string | null
  gender?: string | null
  personality?: string | null
  backstory?: string | null
  voiceStyle?: string | null
  roleplayInstructions?: string | null
  language: string
  isTemplate?: boolean
  isDefaultUser?: boolean
  description?: string | null
  pronouns?: string | null
  species?: string | null
  occupation?: string | null
  appearance?: string | null
  scenario?: string | null
  greeting?: string | null
  exampleDialogue?: string | null
  keyMemories?: string | null
  tags?: string[] | null
  visualProfile?: { portraitUrl?: string | null } | null
}

export type SessionMode = 'CHARACTER_FIRST' | 'STORY_FIRST' | 'ENSEMBLE_FIRST'

export interface SessionSummary {
  id: string
  title: string
  mode: string
  status: string
  language: string
  participants?: Array<{ id: string; displayName: string; characterId: string; character?: CharacterSummary }>
  userCharacterId?: string | null
  userCharacterName?: string | null
}

export type ScenePhase = 'INTRO' | 'BUILD' | 'INTIMATE' | 'CLIMAX' | 'AFTERCARE'

export interface SceneTransition {
  id: string
  action: 'START' | 'ADVANCE' | 'AFTERCARE' | 'COMPLETE' | 'INTENSITY'
  fromPhase: ScenePhase | null
  toPhase: ScenePhase
  intensity: number
  createdAt: string
}

export interface IntimateSceneState {
  id: string
  phase: ScenePhase
  intensity: number
  intimateModeEnabled: boolean
  completedAt: string | null
  situation: string | null
  transitions?: SceneTransition[]
  runtimeEvents?: Array<{ id: string; eventType: RuntimeNarrativeEvent; data: Record<string, unknown>; createdAt: string }>
}

export interface IntimateScenePayload {
  sceneState: IntimateSceneState | null
  transitions: SceneTransition[]
}

export type RuntimeNarrativeEvent = 'character-mood-change' | 'relationship-shift' | 'dialogue-trigger'

export interface ChatMessage {
  id: string
  role: 'USER' | 'ASSISTANT' | 'SYSTEM'
  content: string
  participantId?: string | null
  createdAt: string
}

interface SessionDetail extends SessionSummary {
  messages: ChatMessage[]
  hasMoreMessages?: boolean
  sceneState?: IntimateSceneState | null
}

export interface StreamFailure {
  code: string
  message: string
  retryable: boolean
}

export interface StreamHandlers {
  onToken(text: string): void
  onDone(payload: { userMessage: ChatMessage; assistantMessage: ChatMessage; meta?: unknown }): void
  onError(error: StreamFailure): void
}

function parseFrame(frame: string, handlers: StreamHandlers): boolean {
  const lines = frame.split(/\r?\n/)
  const event = lines.find((line) => line.startsWith('event:'))?.slice(6).trim()
  const data = lines.filter((line) => line.startsWith('data:')).map((line) => line.slice(5).trimStart()).join('\n')
  if (!event || !data) return false

  try {
    const payload = JSON.parse(data) as {
      text?: string
      data?: { userMessage: ChatMessage; assistantMessage: ChatMessage; meta?: unknown }
      error?: StreamFailure
    }
    if (event === 'token' && typeof payload.text === 'string') handlers.onToken(payload.text)
    else if (event === 'done' && payload.data?.assistantMessage) handlers.onDone(payload.data)
    else if (event === 'error' && payload.error) handlers.onError(payload.error)
    return event === 'done' || event === 'error'
  } catch {
    handlers.onError({ code: 'INVALID_STREAM', message: 'The server sent an unreadable response.', retryable: true })
    return true
  }
}

export const api = {
  getLocalAuthStatus: () => request<{ configured: boolean; required: boolean }>('/auth/status'),
  setupLocalProfile: (pin: string, name?: string) =>
    request<{ id: string; name: string | null }>('/profile/setup', {
      method: 'POST',
      body: JSON.stringify({ pin, ...(name ? { name } : {}) }),
    }),
  verifyLocalPin: (pin: string) =>
    request<void>('/profile/verify', { method: 'POST', headers: { 'X-Local-PIN': pin } }),
  listSessions: (signal?: AbortSignal) => request<SessionSummary[]>('/sessions', { signal }),
  getSession: (id: string) => request<SessionDetail>(`/sessions/${encodeURIComponent(id)}`),
  async getOlderMessages(sessionId: string, before: string): Promise<{ messages: ChatMessage[]; nextCursor: string | null }> {
    const query = new URLSearchParams({ before, limit: '100' })
    const response = await fetch(apiUrl(`/sessions/${encodeURIComponent(sessionId)}/messages?${query}`), {
      headers: requestHeaders(),
      cache: 'no-store',
    })
    if (!response.ok) {
      const body = await response.json().catch(() => ({})) as { error?: string; message?: string }
      throw new ApiError(response.status, body.error ?? 'UNKNOWN', body.message ?? response.statusText)
    }
    const payload = await response.json() as { data: ChatMessage[]; nextCursor: string | null }
    return { messages: payload.data, nextCursor: payload.nextCursor }
  },
  getIntimateScene: (id: string) => request<IntimateScenePayload>(`/sessions/${encodeURIComponent(id)}/intimate-scene`),
  recordRuntimeEvent: (id: string, eventType: RuntimeNarrativeEvent, data: Record<string, unknown>) => request<{ id: string }>(`/sessions/${encodeURIComponent(id)}/intimate-scene/runtime-events`, { method: 'POST', body: JSON.stringify({ eventType, data }) }),
  startIntimateScene: (id: string, intensity: number, situation: string) => request<IntimateScenePayload>(`/sessions/${encodeURIComponent(id)}/intimate-scene/start`, { method: 'POST', body: JSON.stringify({ intensity, situation }) }),
  setIntimateSceneIntensity: (id: string, intensity: number) => request<IntimateScenePayload>(`/sessions/${encodeURIComponent(id)}/intimate-scene/intensity`, { method: 'PATCH', body: JSON.stringify({ intensity }) }),
  advanceIntimateScene: (id: string) => request<IntimateScenePayload>(`/sessions/${encodeURIComponent(id)}/intimate-scene/advance`, { method: 'POST', body: JSON.stringify({}) }),
  moveIntimateSceneToAftercare: (id: string) => request<IntimateScenePayload>(`/sessions/${encodeURIComponent(id)}/intimate-scene/aftercare`, { method: 'POST', body: JSON.stringify({}) }),
  completeIntimateScene: (id: string) => request<IntimateScenePayload>(`/sessions/${encodeURIComponent(id)}/intimate-scene/complete`, { method: 'POST', body: JSON.stringify({}) }),
  listCharacters: () => request<CharacterSummary[]>('/characters'),
  getCharacter: (id: string) => request<CharacterSummary>(`/characters/${encodeURIComponent(id)}`),
  deleteCharacter: (id: string) => request<void>(`/characters/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  updateCharacter: (id: string, input: Record<string, unknown>) => request<CharacterSummary>(`/characters/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) }),
  prepareStoryCast: (input: StoryCastPreviewInput) =>
    request<{ characters: Array<{ name: string; gender?: string; personality?: string; backstory?: string; voiceStyle?: string }>; provider: string }>('/stories/cast', { method: 'POST', body: JSON.stringify(input) }),
  createCharacter: (input: { name: string; title?: string; description?: string; gender?: string; pronouns?: string; species?: string; occupation?: string; appearance?: string; personality?: string; backstory?: string; scenario?: string; greeting?: string; exampleDialogue?: string; keyMemories?: string; tags?: string[]; portraitUrl?: string; voiceStyle?: string; roleplayInstructions?: string; language?: string }) =>
    request<CharacterSummary>('/characters', { method: 'POST', body: JSON.stringify(input) }),
  createSession: (input: { title: string; mode: SessionMode; language: string; characterIds: string[]; characterDisplayNames?: string[]; userCharacterId?: string; userCharacterName?: string }) =>
    request<SessionSummary>('/sessions', { method: 'POST', body: JSON.stringify(input) }),

  async streamReply(sessionId: string, content: string, handlers: StreamHandlers, corpusChunks: CorpusChunk[] = [], allowExternalProcessing = false): Promise<void> {
    let response: Response
    try {
      response = await fetch(apiUrl(`/sessions/${encodeURIComponent(sessionId)}/messages`), {
        method: 'POST',
        headers: { ...requestHeaders(true), accept: 'text/event-stream' },
        body: JSON.stringify({ content, corpusChunks, allowExternalProcessing }),
      })
    } catch {
      handlers.onError({ code: 'NETWORK', message: 'Could not reach the Nibhrito server.', retryable: true })
      return
    }

    if (!response.ok || !response.body) {
      const body = await response.json().catch(() => ({})) as { error?: string; message?: string; retryable?: boolean }
      handlers.onError({
        code: body.error ?? 'NETWORK',
        message: body.message ?? `The server returned ${response.status}.`,
        retryable: body.retryable ?? response.status >= 500,
      })
      return
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let finished = false
    try {
      while (!finished) {
        const { done, value } = await reader.read()
        buffer += decoder.decode(value, { stream: !done })
        const frames = buffer.split(/\r?\n\r?\n/)
        buffer = frames.pop() ?? ''
        for (const frame of frames) {
          if (parseFrame(frame, handlers)) {
            finished = true
            break
          }
        }
        if (done) break
      }
      if (!finished && buffer.trim()) finished = parseFrame(buffer, handlers)
      if (!finished) handlers.onError({ code: 'STREAM_ENDED', message: 'The response stream ended before completion.', retryable: true })
    } catch {
      handlers.onError({ code: 'STREAM_INTERRUPTED', message: 'The response stream was interrupted.', retryable: true })
    } finally {
      reader.releaseLock()
    }
  },
}
