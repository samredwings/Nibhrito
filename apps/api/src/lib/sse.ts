import type { Response } from 'express'

export interface SseChannel {
  send(event: string, data: unknown): void
  heartbeat(): void
  close(): void
  readonly open: boolean
}

/** A small, disconnect-safe Server-Sent Events writer. */
export function openSse(res: Response): SseChannel {
  res.status(200)
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache, no-transform')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')
  res.flushHeaders?.()

  let open = true
  res.on('close', () => {
    open = false
  })

  const canWrite = () => open && !res.writableEnded && !res.destroyed

  return {
    get open() {
      return canWrite()
    },
    send(event, data) {
      if (!canWrite()) return
      // SSE event names are tokens; reject newlines to prevent frame injection.
      if (!/^[A-Za-z0-9_-]+$/.test(event)) return
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    },
    heartbeat() {
      if (!canWrite()) return
      res.write(': ping\n\n')
    },
    close() {
      if (canWrite()) res.end()
      open = false
    },
  }
}
