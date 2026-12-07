import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { z } from 'zod'

const router: Router = Router()

const JobCreateSchema = z.object({
  type: z.enum(['IMAGE_GENERATION', 'AUDIO_SYNTHESIS', 'SUMMARY_ROLLUP', 'CORPUS_INDEXING']),
})

router.get('/', async (_req, res) => {
  try {
    const jobs = await prisma.generationJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
    })
    res.json({ data: jobs })
  } catch (error) {
    res.status(500).json({ error: 'JOB_FETCH_FAILED', message: 'Could not fetch jobs' })
  }
})

router.post('/', async (req, res) => {
  try {
    const { type } = JobCreateSchema.parse(req.body)
    const job = await prisma.generationJob.create({
      data: {
        type,
        status: 'QUEUED',
        progress: 0,
      },
    })
    res.status(201).json({ data: job })
  } catch (error) {
    res.status(400).json({ error: 'INVALID_JOB_REQUEST', message: 'Invalid job type' })
  }
})

router.get('/:id', async (req, res) => {
  try {
    const job = await prisma.generationJob.findUnique({ where: { id: req.params.id } })
    if (!job) {
      res.status(404).json({ error: 'NOT_FOUND', message: 'Job not found' })
      return
    }
    res.json({ data: job })
  } catch (error) {
    res.status(500).json({ error: 'JOB_FETCH_FAILED', message: 'Failed to retrieve job' })
  }
})

router.post('/:id/cancel', async (req, res) => {
  try {
    const job = await prisma.generationJob.update({
      where: { id: req.params.id },
      data: { status: 'CANCELLED' },
    })
    res.json({ data: job })
  } catch (error) {
    res.status(500).json({ error: 'JOB_CANCEL_FAILED', message: 'Could not cancel job' })
  }
})

export default router
