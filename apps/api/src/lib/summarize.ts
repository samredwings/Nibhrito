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
    select: { summary: true },
  })

  const oldest = await prisma.message.findMany({
    where: { sessionId },
    orderBy: { createdAt: 'asc' },
    take: total - KEEP_RECENT,
    select: { role: true, content: true },
  })

  const { summary } = compactSummary({
    previousSummary: session?.summary ?? null,
    messagesToSummarize: oldest,
    maxLength: SUMMARY_MAX,
  })

  await prisma.session.update({ where: { id: sessionId }, data: { summary } })
  return summary
}
