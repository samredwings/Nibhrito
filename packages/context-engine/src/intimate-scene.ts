/**
 * Deterministic phase progression for F-11. This module controls scene state,
 * not prose generation: all characters must be confirmed fictional adults and
 * the user must explicitly confirm consent before a scene can start.
 */
export type IntimateScenePhase = 'INTRO' | 'BUILD' | 'INTIMATE' | 'CLIMAX' | 'AFTERCARE'

export const INTIMATE_SCENE_PHASE_LABELS: Record<IntimateScenePhase, string> = {
  INTRO: 'Introduction',
  BUILD: 'Build-up',
  INTIMATE: 'Intimate',
  CLIMAX: 'Climax',
  AFTERCARE: 'Aftercare',
}

export function getIntimateSceneLadder(intensity: number): IntimateScenePhase[] {
  if (!Number.isInteger(intensity) || intensity < 1 || intensity > 10) {
    throw new Error('Intensity must be an integer between 1 and 10.')
  }

  if (intensity <= 3) return ['INTRO', 'BUILD', 'AFTERCARE']
  if (intensity <= 6) return ['INTRO', 'BUILD', 'INTIMATE', 'AFTERCARE']
  return ['INTRO', 'BUILD', 'INTIMATE', 'CLIMAX', 'AFTERCARE']
}

export function getNextIntimateScenePhase(
  current: IntimateScenePhase,
  intensity: number,
): IntimateScenePhase | null {
  const ladder = getIntimateSceneLadder(intensity)
  const index = ladder.indexOf(current)
  if (index < 0) throw new Error('Current phase is not available at this intensity.')
  return ladder[index + 1] ?? null
}

export function isAdultCast(cast: ReadonlyArray<{ age: number | null | undefined }>): boolean {
  return cast.length > 0 && cast.every((character) => Number.isInteger(character.age) && (character.age ?? 0) >= 18)
}
