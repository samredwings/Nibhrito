import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, type StreamHandlers } from './api'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('chat external processing consent', () => {
  it('sends false when a caller does not explicitly provide cloud consent', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        error: 'EXTERNAL_PROCESSING_CONFIRMATION_REQUIRED',
        message: 'Cloud processing requires consent.',
      }), {
        status: 428,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const handlers: StreamHandlers = {
      onToken: vi.fn(),
      onDone: vi.fn(),
      onError: vi.fn(),
    }

    await api.streamReply('00000000-0000-4000-8000-000000000001', 'Keep this local by default.', handlers)

    const requestInit = fetchMock.mock.calls[0]?.[1]
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({
      content: 'Keep this local by default.',
      allowExternalProcessing: false,
    })
    expect(handlers.onError).toHaveBeenCalledWith(expect.objectContaining({
      code: 'EXTERNAL_PROCESSING_CONFIRMATION_REQUIRED',
    }))
  })

  it('sends true only when the caller explicitly grants cloud consent', async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      new Response(JSON.stringify({
        error: 'EXTERNAL_PROCESSING_CONFIRMATION_REQUIRED',
        message: 'Cloud processing requires consent.',
      }), {
        status: 428,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const handlers: StreamHandlers = {
      onToken: vi.fn(),
      onDone: vi.fn(),
      onError: vi.fn(),
    }

    await api.streamReply('00000000-0000-4000-8000-000000000001', 'This turn may use cloud processing.', handlers, [], true)

    const requestInit = fetchMock.mock.calls[0]?.[1]
    expect(JSON.parse(String(requestInit?.body))).toMatchObject({
      allowExternalProcessing: true,
    })
  })
})
