export type ProviderErrorCode =
  | 'QUOTA'
  | 'ASLEEP'
  | 'REFUSED'
  | 'TIMEOUT'
  | 'NETWORK'
  | 'BAD_INPUT'
  | 'INTERNAL'

export class ProviderError extends Error {
  constructor(
    public code: ProviderErrorCode,
    message: string,
    public retryable: boolean = false
  ) {
    super(message)
    this.name = 'ProviderError'
  }
}

const SECRET_PATTERNS = [
  /api[-_]?key["']?\s*[:=]\s*["']?[a-zA-Z0-9-_]{16,}/gi,
  /token["']?\s*[:=]\s*["']?[a-zA-Z0-9-_]{16,}/gi,
  /authorization["']?\s*[:=]\s*["']?bearer\s+[a-zA-Z0-9-_]+/gi,
  /sk-[a-zA-Z0-9]{20,}/g,
  /hf_[a-zA-Z0-9]{20,}/g,
]

export function redact(text: string): string {
  let result = text
  for (const pattern of SECRET_PATTERNS) {
    result = result.replace(pattern, (match) => {
      const visible = match.slice(0, 4)
      return visible + '***REDACTED***'
    })
  }
  return result
}

export function mapHttpStatusToError(
  status: number,
  body?: string
): ProviderError {
  // Provider bodies are untrusted and may contain credentials. Discard them.
  void body
  if (status === 429) {
    return new ProviderError('QUOTA', 'Rate limit exceeded', true)
  }
  if (status === 503 || status === 502) {
    return new ProviderError('ASLEEP', 'Service unavailable', true)
  }
  if (status === 408) {
    return new ProviderError('TIMEOUT', 'Request timeout', true)
  }
  if (status === 400) {
    return new ProviderError('BAD_INPUT', `Bad request: ${redact(body || '')}`, false)
  }
  if (status === 401 || status === 403) {
    return new ProviderError('REFUSED', 'The provider rejected the credentials', false)
  }
  if (status >= 500) {
    return new ProviderError('INTERNAL', `Provider server error ${status}`, false)
  }
  return new ProviderError('NETWORK', `Provider HTTP ${status}`, true)
}
