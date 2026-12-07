import { compactSummary } from '@nibhrito/context-engine'
import { prisma } from './prisma'

const THRESHOLD = 24
const KEEP_RECENT = 8
const SUMMARY_MAX = 4000

/**
 * Compacts older turns into session.summary. Called after a successful reply,
 * so a failed generation never rewrites history.
 */
export async function refreshSummary(sessionId: string): Promise<string | null> {
  const total = await prisma.message.count({ where: { sessionId } })
  if (total <= THRESHOLD) return null

  const session = await prisma.session.findUnique({
    where: { id: sessionId },
    select: { summary: true, summaryMessageCount: true },
  })
  if (!session) return null

  const summarizedCount = Math.min(session.summaryMessageCount, total)
  const messagesAvailable = total - summarizedCount
  const messagesToCompact = messagesAvailable - KEEP_RECENT
  if (messagesToCompact <= 0) return null

  const messages = await prisma.message.findMany({
    where: { sessionId },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    skip: summarizedCount,
    take: messagesToCompact,
    select: { role: true, content: true },
  })
  if (messages.length === 0) return null

  const { summary } = compactSummary({
    previousSummary: session.summary,
    messagesToSummarize: messages,
    maxLength: SUMMARY_MAX,
  })

  const updated = await prisma.session.updateMany({
    where: { id: sessionId, summaryMessageCount: session.summaryMessageCount },
    data: { summary, summaryMessageCount: summarizedCount + messages.length },
  })
  if (updated.count !== 1) return null
  return summary
}
