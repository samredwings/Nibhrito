import { Router } from 'express'
import auth from './auth'
import profile from './profile'
import characters from './characters'
import sessions from './sessions'
import memories from './memories'
import lorebook from './lorebook'
import stories from './stories'
import providers from './providers'
import backup from './backup'
import jobs from './jobs'
import media from './media'

const router: Router = Router()

router.use('/auth', auth)
router.use('/profile', profile)
router.use('/characters', characters)
router.use('/sessions', sessions)
router.use('/memories', memories)
router.use('/lorebook', lorebook)
router.use('/stories', stories)
router.use('/providers', providers)
router.use('/backup', backup)
router.use('/jobs', jobs)
router.use('/media', media)

export default router
