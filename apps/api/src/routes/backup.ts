import { Router } from 'express'
import { prisma } from '../lib/prisma'

const router: Router = Router()

// GET /api/backup/export - Full database dump
router.get('/export', async (_req, res) => {
  try {
    const [characters, visualProfiles, sessions, participants, messages, memories, lorebook, sceneStates, providers] =
      await Promise.all([
        prisma.character.findMany(),
        prisma.visualProfile.findMany(),
        prisma.session.findMany(),
        prisma.sessionParticipant.findMany(),
        prisma.message.findMany(),
        prisma.memory.findMany(),
        prisma.lorebookEntry.findMany(),
        prisma.sceneState.findMany(),
        prisma.providerConfig.findMany(),
      ])

    const backupBundle = {
      version: '2.0.0',
      exportedAt: new Date().toISOString(),
      data: {
        characters,
        visualProfiles,
        sessions,
        participants,
        messages,
        memories,
        lorebook,
        sceneStates,
        providers,
      },
    }

    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Content-Disposition', `attachment; filename="nibhrito-backup-${Date.now()}.json"`)
    res.send(JSON.stringify(backupBundle, null, 2))
  } catch (error) {
    console.error('Export failed:', error)
    res.status(500).json({ error: 'EXPORT_FAILED', message: 'Database backup export failed' })
  }
})

// POST /api/backup/import - Full restore
router.post('/import', async (req, res) => {
  const bundle = req.body
  if (!bundle || !bundle.data || typeof bundle.data !== 'object') {
    res.status(400).json({ error: 'INVALID_BACKUP_BUNDLE', message: 'Supplied file is not a valid Nibhrito backup' })
    return
  }

  const { characters = [], visualProfiles = [], sessions = [], participants = [], memories = [], lorebook = [] } = bundle.data

  try {
    await prisma.$transaction(async (tx) => {
      // Upsert characters
      for (const char of characters) {
        await tx.character.upsert({
          where: { id: char.id },
          create: char,
          update: char,
        })
      }

      // Upsert visual profiles
      for (const vp of visualProfiles) {
        await tx.visualProfile.upsert({
          where: { id: vp.id },
          create: vp,
          update: vp,
        })
      }

      // Upsert sessions
      for (const s of sessions) {
        await tx.session.upsert({
          where: { id: s.id },
          create: s,
          update: s,
        })
      }

      // Upsert memories
      for (const m of memories) {
        await tx.memory.upsert({
          where: { id: m.id },
          create: m,
          update: m,
        })
      }

      // Upsert lorebook
      for (const l of lorebook) {
        await tx.lorebookEntry.upsert({
          where: { id: l.id },
          create: l,
          update: l,
        })
      }
    })

    res.json({ data: { restored: true, timestamp: new Date().toISOString() } })
  } catch (error) {
    console.error('Import restore failed:', error)
    res.status(500).json({ error: 'IMPORT_FAILED', message: 'Failed to restore database from backup bundle' })
  }
})

export default router
