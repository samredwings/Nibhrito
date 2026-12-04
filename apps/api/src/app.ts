import express, { type Express } from 'express'
import cors from 'cors'
import routes from './routes'
import profile from './routes/profile'
import { errorHandler } from './middleware/error'
import { localAuth } from './middleware/auth'

const DEFAULT_ALLOWED_ORIGINS = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
]

export function createApp(): Express {
  const app: Express = express()
  const allowedOrigins = new Set([
    ...DEFAULT_ALLOWED_ORIGINS,
    ...(process.env.NIBHRITO_CORS_ORIGINS ?? '')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
  ])

  // CORS alone only hides responses; reject the request itself so an untrusted
  // website cannot invoke the unauthenticated first-run profile setup route.
  app.use((req, res, next) => {
    const origin = req.get('origin')
    if (origin && !allowedOrigins.has(origin)) {
      res.status(403).json({
        error: 'ORIGIN_FORBIDDEN',
        message: 'This origin is not allowed to access the Nibhrito API.',
      })
      return
    }
    next()
  })
  app.use(cors({
    origin: (origin, callback) => callback(null, Boolean(origin && allowedOrigins.has(origin))),
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Local-PIN', 'Accept'],
  }))
  app.use(express.json({ limit: '10mb' }))

  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', version: process.env.APP_VERSION || '0.1.0' })
  })

  app.use('/api/profile', profile)
  app.use('/api', localAuth)
  app.use('/api', routes)
  app.use(errorHandler)
  app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Endpoint not found' })
  })

  return app
}
