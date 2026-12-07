import path from 'node:path'

export interface VisualReferenceSheet {
  characterId: string
  characterName: string
  hairColor?: string
  eyeColor?: string
  clothingStyle?: string
  definingFeatures?: string[]
  referenceUrl?: string
}

/**
 * Builds appearance consistency prompt anchors (F-27).
 * Prevents identity drift across generated portraits and scene beats.
 */
export function buildAppearanceConsistencyPrompt(sheet: VisualReferenceSheet, sceneContext?: string): string {
  const parts: string[] = [
    `Character portrait: ${sheet.characterName}`,
    'High aesthetic realism, consistent anatomical identity, photographic composition',
  ]

  if (sheet.hairColor) parts.push(`hair: ${sheet.hairColor}`)
  if (sheet.eyeColor) parts.push(`eyes: ${sheet.eyeColor}`)
  if (sheet.clothingStyle) parts.push(`wearing: ${sheet.clothingStyle}`)
  if (sheet.definingFeatures && sheet.definingFeatures.length > 0) {
    parts.push(`features: ${sheet.definingFeatures.join(', ')}`)
  }
  if (sceneContext) {
    parts.push(`setting: ${sceneContext}`)
  }

  return parts.join(', ')
}

/**
 * Supported media MIME types and verification.
 */
export const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'video/mp4',
  'video/webm',
  'text/plain',
  'text/markdown',
])

export function validateMediaUpload(filename: string, mimeType: string, sizeBytes: number, maxMb = 25): { valid: boolean; error?: string } {
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return { valid: false, error: `Unsupported media type: ${mimeType}` }
  }

  const maxBytes = maxMb * 1024 * 1024
  if (sizeBytes > maxBytes) {
    return { valid: false, error: `File size exceeds ${maxMb}MB limit` }
  }

  const ext = path.extname(filename).toLowerCase()
  if (!ext) {
    return { valid: false, error: 'File must have an extension' }
  }

  return { valid: true }
}
