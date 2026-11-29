import { describe, expect, it } from 'vitest'
import { mapHttpStatusToError, redact } from './errors'

describe('redact', () => {
  it('replaces API keys without retaining any part of the credential', () => {
    expect(redact('api_key=abcdefghijklmnop')).toBe('[REDACTED]')
  })

  it('leaves safe text unchanged', () => {
    expect(redact('The provider returned a harmless validation message.')).toBe(
      'The provider returned a harmless validation message.'
    )
  })
})

describe('mapHttpStatusToError', () => {
  it('does not echo a provider body in HTTP 400 errors', () => {
    const error = mapHttpStatusToError(400, 'token=abcdefghijklmnop')

    expect(error.code).toBe('BAD_INPUT')
    expect(error.message).toBe('The provider rejected the request')
    expect(error.message).not.toContain('abcdefghijklmnop')
  })
})
