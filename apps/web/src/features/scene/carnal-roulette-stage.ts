export type CarnalRoulettePhase = 'INTRO' | 'BUILD' | 'INTIMATE' | 'CLIMAX' | 'AFTERCARE'

export interface CarnalRouletteStagePresentation {
  phase: CarnalRoulettePhase
  step: number
  title: string
  description: string
  intensity: number
  progress: number
  canAdvance: boolean
  isAftercare: boolean
}

const STAGES: Record<CarnalRoulettePhase, Pick<CarnalRouletteStagePresentation, 'step' | 'title' | 'description'>> = {
  INTRO: {
    step: 1,
    title: 'Set the scene',
    description: 'Ease into the setting, check in, and let the story find its pace.',
  },
  BUILD: {
    step: 2,
    title: 'Build the atmosphere',
    description: 'Shape the mood together. The next beat stays in your hands.',
  },
  INTIMATE: {
    step: 3,
    title: 'Stay present',
    description: 'Keep the moment intentional and within the boundaries you set.',
  },
  CLIMAX: {
    step: 4,
    title: 'The high point',
    description: 'Reach the scene’s narrative peak, then take time to reconnect.',
  },
  AFTERCARE: {
    step: 5,
    title: 'Reconnect',
    description: 'Pause, decompress, and check in before you close the scene.',
  },
}

export function getCarnalRouletteStagePresentation(
  phase: CarnalRoulettePhase,
  rawIntensity: number,
): CarnalRouletteStagePresentation {
  const stage = STAGES[phase] ?? STAGES.INTRO
  const intensity = Number.isFinite(rawIntensity)
    ? Math.min(10, Math.max(1, Math.round(rawIntensity)))
    : 5

  return {
    phase,
    ...stage,
    intensity,
    progress: ((stage.step - 1) / 4) * 100,
    canAdvance: phase !== 'AFTERCARE',
    isAftercare: phase === 'AFTERCARE',
  }
}
