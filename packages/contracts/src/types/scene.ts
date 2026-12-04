export type ScenePhase = 'INTRO' | 'BUILD' | 'INTIMATE' | 'CLIMAX' | 'AFTERCARE'

export interface SceneTransition {
  id: string
  sceneStateId: string
  action: 'START' | 'ADVANCE' | 'AFTERCARE' | 'COMPLETE' | 'INTENSITY'
  fromPhase: ScenePhase | null
  toPhase: ScenePhase
  intensity: number
  createdAt: string | Date
}

export interface SceneState {
  id: string
  sessionId: string
  location?: string | null
  timeOfDay?: string | null
  phase: ScenePhase
  intensity: number
  presentIds: string[]
  intimateModeEnabled?: boolean
  consentConfirmed?: boolean
  completedAt?: string | Date | null
  situation?: string | null
  transitions?: SceneTransition[]
}

export interface SceneStateInput {
  location?: string
  timeOfDay?: string
  phase?: ScenePhase
  intensity?: number
  presentIds?: string[]
}
