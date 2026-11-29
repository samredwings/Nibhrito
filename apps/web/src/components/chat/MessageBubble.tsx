"use client"

export interface ChatMessage {
  id: string
  role: string
  content: string
  createdAt?: string | Date
}

interface MessageBubbleProps {
  message: ChatMessage
  characterName: string
  avatarUrl?: string | null
}

export default function MessageBubble({
  message,
  characterName,
  avatarUrl,
}: MessageBubbleProps) {
  const isUser = message.role.toUpperCase() === 'USER'
  const timestamp = message.createdAt ? new Date(message.createdAt) : null
  const timeLabel = timestamp && !Number.isNaN(timestamp.getTime())
    ? timestamp.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
    : null

  return (
    <article className={`chat-message ${isUser ? 'chat-message-user' : 'chat-message-assistant'}`}>
      {!isUser ? (
        <div className="chat-message-author">
          <div className="chat-avatar" aria-hidden="true">
            {avatarUrl ? (
              // The API only returns a user-provided portrait URL for this character.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="" />
            ) : (
              characterName.slice(0, 1).toLocaleUpperCase()
            )}
          </div>
          <span>{characterName}</span>
        </div>
      ) : null}

      <div className="chat-bubble">
        <p>{message.content}</p>
        {timeLabel ? <time dateTime={timestamp?.toISOString()}>{timeLabel}</time> : null}
      </div>
    </article>
  )
}
