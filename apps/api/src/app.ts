import express, { type Express } from 'express'
import cors from 'cors'
import routes from './routes'
import profile from './routes/profile'
import { localAuth } from './middleware/auth'
import { errorHandler } from './middleware/error'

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

  // PIN enforcement is explicitly enabled for trusted LAN deployments. The
  // server startup guard refuses a non-loopback bind without this protection.
  if (process.env.NIBHRITO_REQUIRE_LOCAL_PIN === 'true') app.use('/api', localAuth)
  app.use('/api/profile', profile)
  app.use('/api', routes)
  app.use(errorHandler)
  app.use((_req, res) => {
    res.status(404).json({ error: 'NOT_FOUND', message: 'Endpoint not found' })
  })

  return app
}
