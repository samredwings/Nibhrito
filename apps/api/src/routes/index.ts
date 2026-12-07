import { Router } from 'express'
import auth from './auth'
import profile from './profile'
import characters from './characters'
import sessions from './sessions'
import messages from './messages'
import memories from './memories'
import lorebook from './lorebook'
import stories from './stories'
import providers from './providers'

const router: Router = Router()

router.use('/auth', auth)
router.use('/profile', profile)
router.use('/characters', characters)
router.use('/sessions', sessions)
router.use('/messages', messages)
router.use('/memories', memories)
router.use('/lorebook', lorebook)
router.use('/stories', stories)
router.use('/providers', providers)

export default router
