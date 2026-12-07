export interface SpeechRecognitionResult {
  transcript: string
  confidence: number
  isFinal: boolean
}

export interface VoiceConfig {
  voiceId?: string
  pitch?: number
  rate?: number
  volume?: number
  language: string
}

/**
 * Browser Web Speech API Speech-to-Text Driver with graceful fallback.
 */
export class BrowserSTTDriver {
  private recognition: any = null
  private isListening = false

  constructor(private language = 'bn-BD') {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      if (SpeechRecognition) {
        this.recognition = new SpeechRecognition()
        this.recognition.continuous = true
        this.recognition.interimResults = true
        this.recognition.lang = language
      }
    }
  }

  public isSupported(): boolean {
    return Boolean(this.recognition)
  }

  public start(onResult: (res: SpeechRecognitionResult) => void, onError: (err: any) => void): void {
    if (!this.recognition || this.isListening) return
    this.isListening = true

    this.recognition.onresult = (event: any) => {
      const last = event.results[event.results.length - 1]
      onResult({
        transcript: last[0].transcript,
        confidence: last[0].confidence,
        isFinal: last.isFinal,
      })
    }

    this.recognition.onerror = (err: any) => {
      this.isListening = false
      onError(err)
    }

    this.recognition.onend = () => {
      this.isListening = false
    }

    this.recognition.start()
  }

  public stop(): void {
    if (this.recognition && this.isListening) {
      this.recognition.stop()
      this.isListening = false
    }
  }
}

/**
 * Speech Synthesis TTS Engine driver.
 */
export class BrowserTTSDriver {
  public speak(text: string, config: VoiceConfig, onEnd?: () => void): void {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      onEnd?.()
      return
    }

    window.speechSynthesis.cancel() // Interrupt any current playback
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = config.language || 'bn-BD'
    if (config.rate) utterance.rate = config.rate
    if (config.pitch) utterance.pitch = config.pitch
    if (config.volume) utterance.volume = config.volume

    if (onEnd) {
      utterance.onend = () => onEnd()
      utterance.onerror = () => onEnd()
    }

    window.speechSynthesis.speak(utterance)
  }

  public cancel(): void {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
  }
}

export interface AvatarExpressionState {
  mouthOpen: number // 0 (closed) to 1 (wide open)
  eyeBlink: boolean
  headTiltDeg: number
}

/**
 * Audio-reactive expression calculator for F-24 (Video-style call portrait motion).
 * Converts audio buffer amplitudes into mouth opening levels and realistic blinks.
 */
export class AudioReactiveAvatarEngine {
  private lastBlinkTime = Date.now()
  private isBlinking = false

  public computeFrame(amplitude: number): AvatarExpressionState {
    const now = Date.now()

    // Autonomous natural eye blink every 3 to 5 seconds
    if (!this.isBlinking && now - this.lastBlinkTime > 3500 + Math.random() * 2000) {
      this.isBlinking = true
      this.lastBlinkTime = now
    } else if (this.isBlinking && now - this.lastBlinkTime > 150) {
      this.isBlinking = false
      this.lastBlinkTime = now
    }

    // Map audio amplitude (0 to 1) to realistic mouth movement
    const mouthOpen = Math.min(1, Math.max(0, amplitude * 1.8))
    const headTiltDeg = Math.sin(now / 1200) * 2

    return {
      mouthOpen,
      eyeBlink: this.isBlinking,
      headTiltDeg,
    }
  }
}
