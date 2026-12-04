import { afterAll, describe, expect, it } from 'vitest'
import request from 'supertest'
import { createApp } from '../app'
import { prisma } from '../lib/prisma'

const app = createApp()

afterAll(async () => {
  await prisma.$disconnect()
})

describe('API routes', () => {
  it('protects auth status in production', async () => {
    const old = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      const response = await request(app).get('/api/auth/status')
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ error: 'UNAUTHORIZED', message: 'PIN required' })
    } finally {
      if (old === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = old
    }
  })

  it('blocks untrusted browser origins before they can call first-run profile setup', async () => {
    const response = await request(app)
      .post('/api/profile/setup')
      .set('Origin', 'https://attacker.example')
      .send({ pin: '123456' })

    expect(response.status).toBe(403)
    expect(response.body.error).toBe('ORIGIN_FORBIDDEN')
    expect(response.headers['access-control-allow-origin']).toBeUndefined()
  })

  it('allows the Capacitor WebView origin to complete a CORS preflight', async () => {
    const response = await request(app)
      .options('/api/profile/setup')
      .set('Origin', 'https://localhost')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type')

    expect(response.status).toBe(204)
    expect(response.headers['access-control-allow-origin']).toBe('https://localhost')
  })

  it('requires a PIN on protected production routes', async () => {
    const old = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      const response = await request(app).get('/api/providers/health')
      expect(response.status).toBe(401)
      expect(response.body).toEqual({ error: 'UNAUTHORIZED', message: 'PIN required' })
    } finally {
      if (old === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = old
    }
  })

  it('returns health payload', async () => {
    const response = await request(app).get('/health')
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ status: 'ok' })
  })

  it('returns not found shape', async () => {
    const response = await request(app).get('/not-a-route')
    expect(response.status).toBe(404)
    expect(response.body).toEqual({ error: 'NOT_FOUND', message: 'Endpoint not found' })
  })

  it('validates character payload', async () => {
    const response = await request(app).post('/api/characters').send({ name: '' })
    expect(response.status).toBe(400)
    expect(response.body.error).toBe('VALIDATION_ERROR')
  })

  it('returns 404 when patching a nonexistent session', async () => {
    const response = await request(app)
      .patch(`/api/sessions/${crypto.randomUUID()}`)
      .send({ title: 'Missing session' })
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('returns 404 when deleting a nonexistent session', async () => {
    const response = await request(app).delete(`/api/sessions/${crypto.randomUUID()}`)
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('returns 404 when patching a nonexistent character', async () => {
    const response = await request(app)
      .patch(`/api/characters/${crypto.randomUUID()}`)
      .send({ name: 'Missing character' })
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('returns 404 when deleting a nonexistent character', async () => {
    const response = await request(app).delete(`/api/characters/${crypto.randomUUID()}`)
    expect(response.status).toBe(404)
    expect(response.body.error).toBe('NOT_FOUND')
  })

  it('validates memory payload', async () => {
    const response = await request(app).post('/api/memories').send({ content: '' })
    expect(response.status).toBe(400)
    expect(response.body.error).toBe('VALIDATION_ERROR')
  })

  it('validates lorebook payload', async () => {
    const response = await request(app).post('/api/lorebook').send({ keywords: '', content: '' })
    expect(response.status).toBe(400)
    expect(response.body.error).toBe('VALIDATION_ERROR')
  })
})
