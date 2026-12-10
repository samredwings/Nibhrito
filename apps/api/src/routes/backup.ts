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

function restoreRowWithout(
  row: Record<string, unknown>,
  omittedFields: readonly string[],
): Record<string, unknown> {
  const normalized = normalizeRestoreRow(row)
  for (const field of omittedFields) delete normalized[field]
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
// Existing IDs are updated; omitted records are not deleted. Models with natural
// unique keys are reconciled by those keys, preserving destination IDs and
// remapping dependent foreign keys from the imported bundle.
router.post('/import', async (req, res) => {
  const parsed = BackupSchema.safeParse(req.body)
  if (!parsed.success) {
    res.status(400).json({ error: 'INVALID_BACKUP_BUNDLE', message: 'Backup shape or collection limits are invalid.' })
    return
  }
  const d = parsed.data.data
  try {
    await prisma.$transaction(async (tx) => {
      const participantIds = new Map<string, string>()
      const sceneStateIds = new Map<string, string>()

      for (const row of d.characters) {
        const data = normalizeRestoreRow(row)
        await tx.character.upsert({ where: { id: String(row.id) }, create: data as never, update: data as never })
      }

      for (const row of d.sessions) {
        const data = normalizeRestoreRow(row)
        await tx.session.upsert({ where: { id: String(row.id) }, create: data as never, update: data as never })
      }

      // characterId is unique. Keep the destination row's ID when a profile
      // for the same character already exists; its ID has no dependent rows.
      for (const row of d.visualProfiles) {
        const characterId = String(row.characterId)
        const existing = await tx.visualProfile.findUnique({ where: { characterId } })
        if (existing) {
          await tx.visualProfile.update({
            where: { id: existing.id },
            data: restoreRowWithout(row, ['id', 'characterId']) as never,
          })
          continue
        }

        // A backup ID can belong to a different destination profile. In that
        // case let the database allocate a new ID instead of overwriting it.
        const idCollision = await tx.visualProfile.findUnique({ where: { id: String(row.id) } })
        const data = idCollision ? restoreRowWithout(row, ['id']) : normalizeRestoreRow(row)
        await tx.visualProfile.create({ data: data as never })
      }

      // Resolve the compound (sessionId, characterId) key and remember the
      // effective participant ID for messages imported later in the bundle.
      for (const row of d.participants) {
        const sourceId = String(row.id)
        const sessionId = String(row.sessionId)
        const characterId = String(row.characterId)
        const existing = await tx.sessionParticipant.findUnique({
          where: { sessionId_characterId: { sessionId, characterId } },
        })

        if (existing) {
          await tx.sessionParticipant.update({
            where: { id: existing.id },
            data: restoreRowWithout(row, ['id', 'sessionId', 'characterId']) as never,
          })
          participantIds.set(sourceId, existing.id)
          continue
        }

        const idCollision = await tx.sessionParticipant.findUnique({ where: { id: sourceId } })
        const data = idCollision ? restoreRowWithout(row, ['id']) : normalizeRestoreRow(row)
        const created = await tx.sessionParticipant.create({ data: data as never })
        participantIds.set(sourceId, created.id)
      }

      for (const row of d.messages) {
        const data = normalizeRestoreRow(row)
        if (typeof data.participantId === 'string') {
          data.participantId = participantIds.get(data.participantId) ?? data.participantId
        }
        await tx.message.upsert({
          where: { id: String(row.id) },
          create: data as never,
          update: data as never,
        })
      }

      for (const row of d.memories) {
        const data = normalizeRestoreRow(row)
        await tx.memory.upsert({ where: { id: String(row.id) }, create: data as never, update: data as never })
      }
      for (const row of d.lorebook) {
        const data = normalizeRestoreRow(row)
        await tx.lorebookEntry.upsert({ where: { id: String(row.id) }, create: data as never, update: data as never })
      }

      // sessionId is unique. Preserve an existing destination SceneState ID
      // and remap its imported transitions and runtime events.
      for (const row of d.sceneStates) {
        const sourceId = String(row.id)
        const sessionId = String(row.sessionId)
        const existing = await tx.sceneState.findUnique({ where: { sessionId } })

        if (existing) {
          await tx.sceneState.update({
            where: { id: existing.id },
            data: restoreRowWithout(row, ['id', 'sessionId']) as never,
          })
          sceneStateIds.set(sourceId, existing.id)
          continue
        }

        const idCollision = await tx.sceneState.findUnique({ where: { id: sourceId } })
        const data = idCollision ? restoreRowWithout(row, ['id']) : normalizeRestoreRow(row)
        const created = await tx.sceneState.create({ data: data as never })
        sceneStateIds.set(sourceId, created.id)
      }

      for (const row of d.sceneTransitions) {
        const data = normalizeRestoreRow(row)
        if (typeof data.sceneStateId === 'string') {
          data.sceneStateId = sceneStateIds.get(data.sceneStateId) ?? data.sceneStateId
        }
        await tx.sceneTransition.upsert({
          where: { id: String(row.id) },
          create: data as never,
          update: data as never,
        })
      }
      for (const row of d.sceneRuntimeEvents) {
        const data = normalizeRestoreRow(row)
        if (typeof data.sceneStateId === 'string') {
          data.sceneStateId = sceneStateIds.get(data.sceneStateId) ?? data.sceneStateId
        }
        await tx.sceneRuntimeEvent.upsert({
          where: { id: String(row.id) },
          create: data as never,
          update: data as never,
        })
      }

      // ProviderConfig.name is unique. A matching provider in the destination
      // keeps its ID; an unrelated row occupying the backup ID is left intact.
      for (const row of d.providers) {
        const name = String(row.name)
        const existing = await tx.providerConfig.findUnique({ where: { name } })
        if (existing) {
          await tx.providerConfig.update({
            where: { id: existing.id },
            data: restoreRowWithout(row, ['id', 'name']) as never,
          })
          continue
        }

        const idCollision = await tx.providerConfig.findUnique({ where: { id: String(row.id) } })
        const data = idCollision ? restoreRowWithout(row, ['id']) : normalizeRestoreRow(row)
        await tx.providerConfig.create({ data: data as never })
      }

      for (const row of d.mediaAssets) {
        const data = normalizeRestoreRow(row)
        await tx.mediaAsset.upsert({ where: { id: String(row.id) }, create: data as never, update: data as never })
      }
      for (const row of d.generationJobs) {
        const data = normalizeRestoreRow(row)
        await tx.generationJob.upsert({ where: { id: String(row.id) }, create: data as never, update: data as never })
      }
    })
    res.json({ data: { restored: true, timestamp: new Date().toISOString(), version: parsed.data.version } })
  } catch (error) {
    console.error('Import restore failed:', error)
    res.status(400).json({ error: 'IMPORT_FAILED', message: 'Backup records could not be restored; transaction rolled back.' })
  }
})

export default router
