import type { ContextSlot } from './types'

export interface SummaryInput {
  previousSummary?: string | null
  messagesToSummarize: Array<{ role: string; content: string }>
  maxLength: number
}

export interface SummaryOutput {
  summary: string
  tokens: number
}

/**
 * Pure function to compact old messages into a rolling summary.
 * In production, this may call a model; here we provide a deterministic
 * fallback that concatenates with truncation.
 */
export function compactSummary(input: SummaryInput): SummaryOutput {
  const messageTexts = input.messagesToSummarize
    .map((m) => `${m.role}: ${m.content}`)
    .join('\n')
  const recentHeader = 'Recent events: '
  const previousHeader = 'Previous context: '
  const separator = input.previousSummary && messageTexts ? '\n\n' : ''
  const recentBudget = Math.min(
    Math.max(0, input.maxLength - recentHeader.length),
    messageTexts.length,
  )
  const recentBlock = messageTexts
    ? `${recentHeader}${messageTexts.slice(-recentBudget)}`
    : ''
  const previousBudget = Math.max(
    0,
    input.maxLength - recentBlock.length - (recentBlock ? separator.length : 0) - previousHeader.length,
  )
  const previousBlock = input.previousSummary && previousBudget > 0
    ? `${previousHeader}${input.previousSummary.slice(-previousBudget)}`
    : ''
  const summary = [previousBlock, recentBlock].filter(Boolean).join(separator)

  // Token estimate: ~0.75 words per token
  const words = summary.trim().split(/\s+/).length
  const tokens = Math.ceil(words / 0.75)

  return { summary, tokens }
}
