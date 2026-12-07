import { Router } from 'express'
import auth from './auth'
import characters from './characters'
import sessions from './sessions'
import providers from './providers'
import memories from './memories'
import lorebook from './lorebook'
import stories from './stories'

const router: Router = Router()

router.use('/auth', auth)
router.use('/characters', characters)
router.use('/sessions', sessions)
router.use('/providers', providers)
router.use('/memories', memories)
router.use('/lorebook', lorebook)
router.use('/stories', stories)

export default router
