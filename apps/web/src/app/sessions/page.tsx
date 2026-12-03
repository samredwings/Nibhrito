"use client"

import { FormEvent, KeyboardEvent, useEffect, useRef, useState } from 'react'
import MessageBubble, { type ChatMessage } from '../../components/chat/MessageBubble'
import ApiConnectionForm from '../../components/network/ApiConnectionForm'
import { getApiBaseUrl, isApiConnectionError } from '../../lib/api-config'

type SessionCharacter = {
  name: string
  visualProfile?: { portraitUrl?: string | null } | null
}

type SessionParticipant = {
  id: string
  displayName: string
  character?: SessionCharacter
}

type SessionRecord = {
  id: string
  title: string
  mode: string
  summary?: string | null
  participants: SessionParticipant[]
}

type ApiMessage = ChatMessage & {
  sessionId?: string
  participantId?: string | null
  role: string
}

type ApiResponse<T> = {
  data?: T
  error?: string
  message?: string
}


export default function SessionChatPage() {
  const [sessionId, setSessionId] = useState('')
  const [session, setSession] = useState<SessionRecord | null>(null)
  const [messages, setMessages] = useState<ApiMessage[]>([])
  const [input, setInput] = useState('')
  const [pin, setPin] = useState('')
  const [pinAttempt, setPinAttempt] = useState('')
  const [pinRequired, setPinRequired] = useState(false)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [connectionRequired, setConnectionRequired] = useState(false)
  const [connectionRetry, setConnectionRetry] = useState(0)
  const scrollEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const participant = session?.participants?.[0]
  const characterName = participant?.displayName || participant?.character?.name || 'Assistant'
  const avatarUrl = participant?.character?.visualProfile?.portraitUrl

  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('id')
    if (!id) {
      setLoading(false)
      setError('Choose a session from your workspace to open its conversation.')
      return
    }
    setSessionId(id)
  }, [])

  useEffect(() => {
    if (!sessionId) return
    const controller = new AbortController()
    setLoading(true)
    setError(null)

    async function load() {
      const headers: HeadersInit = pinAttempt ? { 'x-local-pin': pinAttempt } : {}
      try {
        const [sessionResponse, messagesResponse] = await Promise.all([
          fetch(`${getApiBaseUrl()}/sessions/${sessionId}`, {
            headers,
            cache: 'no-store',
            signal: controller.signal,
          }),
          fetch(`${getApiBaseUrl()}/sessions/${sessionId}/messages`, {
            headers,
            cache: 'no-store',
            signal: controller.signal,
          }),
        ])

        if (sessionResponse.status === 401 || messagesResponse.status === 401) {
          setPinRequired(true)
          setLoading(false)
          return
        }
        if (!sessionResponse.ok || !messagesResponse.ok) {
          throw new Error('Could not load this conversation.')
        }

        const sessionPayload = await sessionResponse.json() as ApiResponse<SessionRecord>
        const messagesPayload = await messagesResponse.json() as ApiResponse<ApiMessage[]>
        if (!sessionPayload.data) throw new Error('The session was not found.')

        setSession(sessionPayload.data)
        setMessages(messagesPayload.data ?? [])
        setPinRequired(false)
        setError(null)
      } catch (loadError) {
        if (loadError instanceof Error && loadError.name !== 'AbortError') {
          setConnectionRequired(isApiConnectionError(loadError))
          setError(loadError.message)
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }

    void load()
    return () => controller.abort()
  }, [sessionId, pinAttempt, connectionRetry])

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, generating])

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const content = input.trim()
    if (!content || generating || pinRequired) return

    const temporaryId = `pending-${Date.now()}`
    const optimisticMessage: ApiMessage = {
      id: temporaryId,
      role: 'USER',
      content,
      createdAt: new Date().toISOString(),
    }

    setMessages((current) => [...current, optimisticMessage])
    setInput('')
    setError(null)
    setGenerating(true)

    let persistedUserMessage = false
    let assistantPlaceholderId: string | null = null
    try {
      const response = await fetch(`${getApiBaseUrl()}/sessions/${sessionId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
          ...(pinAttempt ? { 'x-local-pin': pinAttempt } : {}),
        },
        body: JSON.stringify({ content }),
      })

      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as ApiResponse<{
          userMessage?: ApiMessage
        }>
        if (payload.data?.userMessage) {
          persistedUserMessage = true
          setMessages((current) => [
            ...current.filter((message) => message.id !== temporaryId),
            payload.data!.userMessage!,
          ])
        }
        throw new Error(payload.message || 'The assistant could not complete this response.')
      }

      if (!response.body) throw new Error('No response body received.')

      // The API persists the user turn before opening the SSE response.
      persistedUserMessage = true
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      let finalAssistantMessage: ApiMessage | null = null
      let finalUserMessage: ApiMessage | null = null

      // Render the assistant bubble immediately, then append each incoming delta.
      assistantPlaceholderId = `assistant-${Date.now()}`
      setMessages((current) => [
        ...current,
        {
          id: assistantPlaceholderId!,
          role: 'ASSISTANT',
          content: '',
          createdAt: new Date().toISOString(),
        },
      ])

      function processFrame(frame: string) {
        const data = frame
          .split(/\r?\n/)
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n')
        if (!data || data === '[DONE]') return

        let streamEvent: {
          type: string
          text?: string
          error?: { code: string; message: string; retryable?: boolean }
          data?: { userMessage: ApiMessage; assistantMessage: ApiMessage }
        }
        try {
          streamEvent = JSON.parse(data)
        } catch {
          return
        }

        if (streamEvent.type === 'delta' && streamEvent.text) {
          const delta = streamEvent.text
          setMessages((current) => current.map((message) =>
            message.id === assistantPlaceholderId
              ? { ...message, content: message.content + delta }
              : message
          ))
        } else if (streamEvent.type === 'error' && streamEvent.error) {
          throw new Error(streamEvent.error.message)
        } else if (streamEvent.type === 'done' && streamEvent.data) {
          finalUserMessage = streamEvent.data.userMessage
          finalAssistantMessage = streamEvent.data.assistantMessage
        }
      }

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const frames = buffer.split(/\r?\n\r?\n/)
        buffer = frames.pop() ?? ''
        for (const frame of frames) processFrame(frame)
      }

      buffer += decoder.decode()
      if (buffer.trim()) processFrame(buffer)
      if (!finalAssistantMessage) {
        throw new Error('The response stream ended before completion.')
      }

      setMessages((current) => [
        ...current.filter((message) =>
          message.id !== temporaryId && message.id !== assistantPlaceholderId
        ),
        ...(finalUserMessage ? [finalUserMessage] : []),
        finalAssistantMessage!,
      ])
    } catch (sendError) {
      if (!persistedUserMessage) {
        setMessages((current) => current.filter((message) => message.id !== temporaryId))
        setInput(content)
      }
      setError(sendError instanceof Error ? sendError.message : 'Message could not be sent.')
    } finally {
      setGenerating(false)
      inputRef.current?.focus()
    }
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  function submitPin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pin.trim()) setPinAttempt(pin.trim())
  }

  return (
    <main className="chat-page">
      <header className="chat-header">
        <a href="/" className="chat-back-link" aria-label="Back to sessions">←</a>
        <div className="chat-header-copy">
          <span className="chat-header-kicker">NIBHRITO · PRIVATE SESSION</span>
          <h1>{session?.title || 'Conversation'}</h1>
        </div>
        <span className="chat-session-mode">{session?.mode?.replaceAll('_', ' ') || 'STORY'}</span>
      </header>

      {pinRequired ? (
        <section className="chat-gate">
          <p className="chat-header-kicker">PRIVATE WORKSPACE</p>
          <h2>Enter your local PIN</h2>
          <p>This session is protected by the PIN configured on your Nibhrito API host.</p>
          <form onSubmit={submitPin} className="chat-pin-form">
            <input
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              aria-label="Local PIN"
              value={pin}
              onChange={(event) => setPin(event.target.value)}
              placeholder="Local PIN"
            />
            <button type="submit" disabled={!pin.trim()}>Unlock session</button>
          </form>
          {error ? <p className="chat-error" role="alert">{error}</p> : null}
        </section>
      ) : (
        <>
          <section className="chat-scroll-area" aria-label="Conversation messages">
            <div className="chat-transcript">
              {loading ? <p className="chat-state">Opening your conversation…</p> : null}
              {!loading && messages.length === 0 ? (
                <div className="chat-empty-state">
                  <span className="chat-empty-mark">✦</span>
                  <h2>A quiet beginning</h2>
                  <p>Send a message to start this part of the story.</p>
                </div>
              ) : null}
              {messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  characterName={characterName}
                  avatarUrl={avatarUrl}
                />
              ))}
              {generating ? (
                <div className="chat-generating" role="status" aria-live="polite">
                  <div className="chat-generating-avatar">
                    {avatarUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={avatarUrl} alt="" />
                    ) : characterName.slice(0, 1).toLocaleUpperCase()}
                  </div>
                  <span className="chat-dots"><i /><i /><i /></span>
                  <span>{characterName} is writing</span>
                </div>
              ) : null}
              <div ref={scrollEndRef} />
            </div>
          </section>

          {error ? <p className="chat-error chat-send-error" role="alert">{error}</p> : null}

          <footer className="chat-composer-wrap">
            <form className="chat-composer" onSubmit={sendMessage}>
              <textarea
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder={loading ? 'Loading conversation…' : 'Write a message…'}
                aria-label="Write a message"
                rows={1}
                disabled={loading || generating}
              />
              <button type="submit" aria-label="Send message" disabled={!input.trim() || loading || generating}>
                {generating ? <span className="chat-button-spinner" /> : <span aria-hidden="true">↑</span>}
              </button>
            </form>
            <p className="chat-composer-hint">Enter to send · Shift + Enter for a new line</p>
          </footer>
        </>
      )}
    </main>
  )
}
