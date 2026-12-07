import { describe, expect, it } from 'vitest'
import { validatePortraitFile } from './character-portrait'

describe('character portrait upload validation', () => {
  it('accepts JPEG, PNG and WebP images under the upload limit', () => {
    expect(validatePortraitFile({ type: 'image/jpeg', size: 2_000_000 })).toBeNull()
    expect(validatePortraitFile({ type: 'image/png', size: 2_000_000 })).toBeNull()
    expect(validatePortraitFile({ type: 'image/webp', size: 2_000_000 })).toBeNull()
  })

  it('rejects unsupported formats and oversized source files', () => {
    expect(validatePortraitFile({ type: 'image/svg+xml', size: 1000 })).toContain('JPEG, PNG or WebP')
    expect(validatePortraitFile({ type: 'text/plain', size: 1000 })).toContain('JPEG, PNG or WebP')
    expect(validatePortraitFile({ type: 'image/jpeg', size: 9 * 1024 * 1024 })).toContain('8 MB')
  })
})
