import { describe, expect, it } from 'vitest'
import { getCarnalRouletteStagePresentation } from './carnal-roulette-stage'

describe('getCarnalRouletteStagePresentation', () => {
  it('maps every persisted F-11 phase to a distinct, ordered stage', () => {
    const phases = ['INTRO', 'BUILD', 'INTIMATE', 'CLIMAX', 'AFTERCARE'] as const
    const stages = phases.map((phase) => getCarnalRouletteStagePresentation(phase, 5))

    expect(stages.map((stage) => stage.phase)).toEqual(phases)
    expect(stages.map((stage) => stage.step)).toEqual([1, 2, 3, 4, 5])
    expect(new Set(stages.map((stage) => stage.title)).size).toBe(5)
  })

  it('starts progress at zero and reaches one hundred percent in aftercare', () => {
    expect(getCarnalRouletteStagePresentation('INTRO', 5).progress).toBe(0)
    expect(getCarnalRouletteStagePresentation('AFTERCARE', 5).progress).toBe(100)
  })

  it('clamps intensity to the backend-supported 1–10 range', () => {
    expect(getCarnalRouletteStagePresentation('BUILD', 0).intensity).toBe(1)
    expect(getCarnalRouletteStagePresentation('BUILD', 11).intensity).toBe(10)
    expect(getCarnalRouletteStagePresentation('BUILD', Number.NaN).intensity).toBe(5)
  })

  it('keeps aftercare as a terminal care state rather than offering another advance', () => {
    expect(getCarnalRouletteStagePresentation('AFTERCARE', 4).canAdvance).toBe(false)
    expect(getCarnalRouletteStagePresentation('AFTERCARE', 4).isAftercare).toBe(true)
    expect(getCarnalRouletteStagePresentation('BUILD', 4).canAdvance).toBe(true)
  })
})
