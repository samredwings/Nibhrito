export type ScenePhase = 'INTRO' | 'BUILD' | 'INTIMATE' | 'CLIMAX' | 'AFTERCARE'

export interface SceneState {
  id: string
  sessionId: string
  location?: string | null
  timeOfDay?: string | null
  phase: ScenePhase
  intensity: number
  presentIds: string[]
  situation?: string | null
  intimateModeEnabled?: boolean
  consentConfirmed?: boolean
}

export interface SceneStateInput {
  location?: string
  timeOfDay?: string
  phase?: ScenePhase
  intensity?: number
  presentIds?: string[]
  situation?: string
  intimateModeEnabled?: boolean
  consentConfirmed?: boolean
}
