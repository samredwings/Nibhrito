import { EventEmitter } from 'node:events'
import type { Response } from 'express'
import { describe, expect, it, vi } from 'vitest'
import { openSse } from '../lib/sse'

type TestResponse = EventEmitter & {
  status: (code: number) => unknown
  setHeader: (name: string, value: string) => void
  flushHeaders: () => void
  write: (chunk: string) => boolean
  end: () => void
  writableEnded: boolean
  destroyed: boolean
}

function createResponse() {
  const response = new EventEmitter() as TestResponse
  const status = vi.fn().mockReturnValue(response)
  const setHeader = vi.fn()
  const flushHeaders = vi.fn()
  const write = vi.fn((_chunk: string) => true)
  const end = vi.fn(() => { response.writableEnded = true })
  Object.assign(response, { status, setHeader, flushHeaders, write, end, writableEnded: false, destroyed: false })
  return { response, status, setHeader, flushHeaders, write, end }
}

describe('openSse', () => {
  it('sets streaming headers and flushes them before the first event', () => {
    const { response, status, setHeader, flushHeaders } = createResponse()
    openSse(response as unknown as Response)

    expect(status).toHaveBeenCalledWith(200)
    expect(setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream; charset=utf-8')
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache, no-transform')
    expect(setHeader).toHaveBeenCalledWith('Connection', 'keep-alive')
    expect(setHeader).toHaveBeenCalledWith('X-Accel-Buffering', 'no')
    expect(flushHeaders).toHaveBeenCalledOnce()
  })

  it('writes named JSON events and heartbeat comments using SSE framing', () => {
    const { response, write } = createResponse()
    const channel = openSse(response as unknown as Response)

    channel.send('token', { text: 'Hello' })
    channel.heartbeat()

    expect(write.mock.calls.map(([chunk]) => chunk)).toEqual([
      'event: token\ndata: {"text":"Hello"}\n\n',
      ': ping\n\n',
    ])
  })

  it('does not write to a response after the socket closes', () => {
    const { response, write, end } = createResponse()
    const channel = openSse(response as unknown as Response)
    response.emit('close')

    expect(channel.open).toBe(false)
    channel.send('done', {})
    channel.heartbeat()
    channel.close()

    expect(write).not.toHaveBeenCalled()
    expect(end).not.toHaveBeenCalled()
  })

  it('ends an open response exactly once when the channel closes', () => {
    const { response, end } = createResponse()
    const channel = openSse(response as unknown as Response)

    channel.close()
    channel.close()

    expect(end).toHaveBeenCalledOnce()
    expect(channel.open).toBe(false)
  })
})
