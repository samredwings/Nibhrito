import { Router } from 'express'
import { prisma } from '../lib/prisma'
import { z } from 'zod'

const router: Router = Router()
const RecordSchema = z.object({ id: z.string().min(1) }).passthrough()

function normalizeRestoreRow(row: Record<string, unknown>): Record<string, unknown> {
  const normalized = { ...row }
  for (const key of ['createdAt', 'updatedAt', 'completedAt']) {
    const value = normalized[key]
    if (typeof value === 'string') {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) throw new Error(`Invalid backup date in ${key}`)
      normalized[key] = date
    }
  }
  return normalized
}
const BackupSchema = z.object({
  version: z.string().max(20),
  data: z.object({
    characters: z.array(RecordSchema).max(10_000).default([]),
    visualProfiles: z.array(RecordSchema).max(10_000).default([]),
    sessions: z.array(RecordSchema).max(10_000).default([]),
    participants: z.array(RecordSchema).max(50_000).default([]),
    messages: z.array(RecordSchema).max(250_000).default([]),
    memories: z.array(RecordSchema).max(100_000).default([]),
    lorebook: z.array(RecordSchema).max(50_000).default([]),
    sceneStates: z.array(RecordSchema).max(10_000).default([]),
    sceneTransitions: z.array(RecordSchema).max(100_000).default([]),
    sceneRuntimeEvents: z.array(RecordSchema).max(100_000).default([]),
    providers: z.array(RecordSchema).max(1_000).default([]),
    mediaAssets: z.array(RecordSchema).max(100_000).default([]),
    generationJobs: z.array(RecordSchema).max(100_000).default([]),
  }),
})

// GET /api/backup/export - Full application data export.
router.get('/export', async (_req, res) => {
  try {
    const [characters, visualProfiles, sessions, participants, messages, memories, lorebook,
      sceneStates, sceneTransitions, sceneRuntimeEvents, providers, mediaAssets, generationJobs] =
      await Promise.all([
        prisma.character.findMany(),
        prisma.visualProfile.findMany(),
        prisma.session.findMany(),
        prisma.sessionParticipant.findMany(),
        prisma.message.findMany(),
        prisma.memory.findMany(),
        prisma.lorebookEntry.findMany(),
        prisma.sceneState.findMany(),
        prisma.sceneTransition.findMany(),
        prisma.sceneRuntimeEvent.findMany(),
        prisma.providerConfig.findMany(),
        prisma.mediaAsset.findMany(),
        prisma.generationJob.findMany(),
      ])

    const backupBundle = {
      version: '3.0.0',
      exportedAt: new Date().toISOString(),
      data: { characters, visualProfiles, sessions, participants, messages, memories, lorebook,
        sceneStates, sceneTransitions, sceneRuntimeEvents, providers, mediaAssets, generationJobs },
    }
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Content-Disposition', `attachment; filename="nibhrito-backup-${Date.now()}.json"`)
    res.send(JSON.stringify(backupBundle))
  } catch (error) {
    console.error('Export failed:', error)
    res.status(500).json({ error: 'EXPORT_FAILED', message: 'Database backup export failed' })
  }
})

// POST /api/backup/import - Merge/restore validated records transactionally.
// Existing IDs are updated; omitted records are not deleted.
router.post('/import', async (req, res) => {
  const parsed = BackupSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_BACKUP_BUNDLE', message: 'Backup shape or collection limits are invalid.' })
    return
  }
  const d = parsed.data.data
  try {
    await prisma.$transaction(async (tx) => {
      for (const row of d.characters) await tx.character.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.sessions) await tx.session.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.visualProfiles) await tx.visualProfile.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.participants) await tx.sessionParticipant.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.messages) await tx.message.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.memories) await tx.memory.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.lorebook) await tx.lorebookEntry.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.sceneStates) await tx.sceneState.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.sceneTransitions) await tx.sceneTransition.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.sceneRuntimeEvents) await tx.sceneRuntimeEvent.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.providers) await tx.providerConfig.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.mediaAssets) await tx.mediaAsset.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
      for (const row of d.generationJobs) await tx.generationJob.upsert({ where: { id: String(row.id) }, create: normalizeRestoreRow(row) as never, update: normalizeRestoreRow(row) as never })
    })
    res.json({ data: { restored: true, timestamp: new Date().toISOString(), version: parsed.data.version } })
  } catch (error) {
    console.error('Import restore failed:', error)
    res.status(400).json({ error: 'IMPORT_FAILED', message: 'Backup records could not be restored; transaction rolled back.' })
  }
})

export default router
