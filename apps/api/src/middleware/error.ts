import type { Request, Response, NextFunction } from 'express'
import { Prisma } from '@prisma/client'
import { ZodError } from 'zod'

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  const parserError = err as Error & { type?: string; status?: number }
  if (parserError.type === 'entity.too.large') {
    res.status(413).json({ error: 'PAYLOAD_TOO_LARGE', message: 'Request body exceeds the 10 MB limit.' })
    return
  }
  if (parserError.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'INVALID_JSON', message: 'Request body must contain valid JSON.' })
    return
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Invalid request data',
      details: err.issues,
    })
    return
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2025') {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Resource not found' })
      return
    }

    if (err.code === 'P2002' || err.code === 'P2034') {
      res.status(409).json({ error: 'CONFLICT', message: 'The request conflicts with the current resource state' })
      return
    }
  }

  console.error('Unhandled error:', err)
  res.status(500).json({
    error: 'INTERNAL_ERROR',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error',
  })
}
