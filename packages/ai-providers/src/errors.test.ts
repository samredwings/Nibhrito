import { describe, expect, it } from 'vitest'
import { mapHttpStatusToError, redact } from './errors'

describe('redact', () => {
  it('replaces API keys', () => {
    expect(redact('api_key=abcdefghijklmnop')).toBe('api_***REDACTED***')
  })

  it('leaves safe text unchanged', () => {
    expect(redact('The provider returned a harmless validation message.')).toBe(
      'The provider returned a harmless validation message.'
    )
  })
})

describe('mapHttpStatusToError', () => {
  it('redacts the provider body for HTTP 400 responses', () => {
    const error = mapHttpStatusToError(400, 'token=abcdefghijklmnop')

    expect(error.code).toBe('BAD_INPUT')
    expect(error.message).toBe('Bad request: toke***REDACTED***')
    expect(error.message).not.toContain('abcdefghijklmnop')
  })
})
