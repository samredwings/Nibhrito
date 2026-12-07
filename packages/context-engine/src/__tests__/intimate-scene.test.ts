import { describe, expect, it } from 'vitest'
import {
  getIntimateSceneLadder,
  getNextIntimateScenePhase,
  type IntimateScenePhase,
} from '../intimate-scene'

describe('intimate scene state machine', () => {
  it('uses a restrained ladder at low intensity', () => {
    expect(getIntimateSceneLadder(2)).toEqual(['INTRO', 'BUILD', 'AFTERCARE'])
  })

  it('unlocks the intimate phase at medium intensity', () => {
    expect(getIntimateSceneLadder(5)).toEqual(['INTRO', 'BUILD', 'INTIMATE', 'AFTERCARE'])
  })

  it('unlocks the climax phase only at high intensity', () => {
    expect(getIntimateSceneLadder(8)).toEqual(['INTRO', 'BUILD', 'INTIMATE', 'CLIMAX', 'AFTERCARE'])
  })

  it('advances only to the next phase in the selected ladder', () => {
    expect(getNextIntimateScenePhase('INTRO', 5)).toBe('BUILD')
    expect(getNextIntimateScenePhase('BUILD', 5)).toBe('INTIMATE')
    expect(getNextIntimateScenePhase('INTIMATE', 5)).toBe('AFTERCARE')
    expect(getNextIntimateScenePhase('AFTERCARE', 5)).toBeNull()
  })

  it('never skips directly to a later phase', () => {
    const phase: IntimateScenePhase = 'INTRO'
    expect(getNextIntimateScenePhase(phase, 10)).toBe('BUILD')
  })

  it('rejects invalid intensity values', () => {
    expect(() => getIntimateSceneLadder(0)).toThrow(/between 1 and 10/i)
    expect(() => getIntimateSceneLadder(11)).toThrow(/between 1 and 10/i)
  })

})
