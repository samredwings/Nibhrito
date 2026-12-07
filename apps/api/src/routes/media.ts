import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { z } from 'zod'
import fs from 'node:fs/promises'
import path from 'node:path'

const router: Router = Router()
const UPLOAD_DIR = process.env.MEDIA_STORAGE_DIR || path.join(process.cwd(), 'uploads')

const MediaAssetCreateSchema = z.object({
  filename: z.string().min(1),
  mimeType: z.string().min(1),
  size: z.number().int().nonnegative(),
  url: z.string().min(1),
  sessionId: z.string().uuid().optional(),
  characterId: z.string().uuid().optional(),
})

// GET /api/media - List all assets
router.get('/', async (req, res) => {
  try {
    const { characterId, sessionId } = req.query
    const where: any = {}
    if (typeof characterId === 'string') where.characterId = characterId
    if (typeof sessionId === 'string') where.sessionId = sessionId

    const assets = await prisma.mediaAsset.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    })
    res.json({ data: assets })
  } catch (error) {
    console.error('Failed to list media assets:', error)
    res.status(500).json({ error: 'MEDIA_LIST_FAILED', message: 'Could not fetch media assets' })
  }
})

// POST /api/media - Register metadata for an asset
router.post('/', async (req, res) => {
  try {
    const data = MediaAssetCreateSchema.parse(req.body)
    const asset = await prisma.mediaAsset.create({ data })
    res.status(201).json({ data: asset })
  } catch (error) {
    if (error instanceof z.ZodError) {
      res.status(400).json({ error: 'VALIDATION_ERROR', details: error.errors })
      return
    }
    console.error('Failed to record media asset:', error)
    res.status(500).json({ error: 'MEDIA_CREATE_FAILED', message: 'Could not create media record' })
  }
})

// DELETE /api/media/:id - Remove asset and local file
router.delete('/:id', async (req, res) => {
  try {
    const asset = await prisma.mediaAsset.findUnique({ where: { id: req.params.id } })
    if (!asset) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Media asset not found' })
      return
    }

    if (asset.url.startsWith('/uploads/')) {
      const filePath = path.join(UPLOAD_DIR, path.basename(asset.url))
      await fs.unlink(filePath).catch(() => null)
    }

    await prisma.mediaAsset.delete({ where: { id: req.params.id } })
    res.status(204).send()
  } catch (error) {
    console.error('Failed to delete media asset:', error)
    res.status(500).json({ error: 'MEDIA_DELETE_FAILED', message: 'Could not delete media asset' })
  }
})

export default router
