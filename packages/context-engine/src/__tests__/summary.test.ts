import { describe, expect, it } from 'vitest'
import { compactSummary } from '../summary'

describe('compactSummary', () => {
  it('compacts older turns into a deterministic bounded summary that retains the newest event', () => {
    const result = compactSummary({
      messagesToSummarize: [{ role: 'USER', content: 'They entered the garden.' }, { role: 'ASSISTANT', content: 'The gate closed behind them.' }],
      maxLength: 80,
    })
    expect(result.summary).toContain('ASSISTANT: The gate closed behind them.')
    expect(result.summary.length).toBeLessThanOrEqual(80)
    expect(result.tokens).toBeGreaterThan(0)
  })

  it('keeps the newest events and the tail of the previous summary when bounded', () => {
    const result = compactSummary({
      previousSummary: 'Oldest event. '.repeat(20) + 'Previously, they agreed to meet at dawn.',
      messagesToSummarize: [{ role: 'USER', content: 'They arrived at the station.' }],
      maxLength: 80,
    })

    expect(result.summary).toContain('USER: They arrived at the station.')
    expect(result.summary).toContain('meet at dawn.')
    expect(result.summary.length).toBeLessThanOrEqual(80)
  })
})
