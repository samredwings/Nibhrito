import { afterEach, describe, expect, it, vi } from 'vitest'
import { api, clearLocalPin, setLocalPin } from './api'

afterEach(() => {
  clearLocalPin()
  vi.unstubAllGlobals()
})

describe('local PIN API client', () => {
  it('adds the in-memory PIN to ordinary API requests', async () => {
    const fetchMock = vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    setLocalPin('4821')

    await api.listSessions()

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ 'X-Local-PIN': '4821' })
  })

  it('adds the in-memory PIN to older-message requests', async () => {
    const fetchMock = vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(
      new Response(JSON.stringify({ data: [], nextCursor: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    setLocalPin('4821')

    await api.getOlderMessages('session-1', 'message-1')

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ 'X-Local-PIN': '4821' })
  })

  it('adds the in-memory PIN to streamed chat requests', async () => {
    const fetchMock = vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(
      new Response(JSON.stringify({ error: 'FORBIDDEN', message: 'Invalid local PIN' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    setLocalPin('4821')

    await api.streamReply('session-1', 'hello', {
      onToken: () => undefined,
      onDone: () => undefined,
      onError: () => undefined,
    })

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({
      'X-Local-PIN': '4821',
      accept: 'text/event-stream',
    })
  })

  it('stops attaching a PIN after the local API target changes', async () => {
    const fetchMock = vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(
      new Response(JSON.stringify({ data: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)
    setLocalPin('4821')
    clearLocalPin()

    await api.listSessions()

    expect(fetchMock.mock.calls[0][1]?.headers).not.toHaveProperty('X-Local-PIN')
  })

  it('uses the supplied PIN for verification before caching it', async () => {
    const fetchMock = vi.fn<Parameters<typeof fetch>, Promise<Response>>().mockResolvedValue(
      new Response(null, { status: 204 }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await api.verifyLocalPin('4821')

    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ 'X-Local-PIN': '4821' })
  })
})
