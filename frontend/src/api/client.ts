const API_PREFIX = '/api/v1/'

export type ApiOptions = Pick<RequestInit, 'method' | 'headers' | 'signal'> & (
  { json?: unknown; form?: never } | { form: FormData; json?: never }
)

export type ApiResult<T> = {
  status: number
  requestId: string | null
  data: T | undefined
}

type ApiErrorOptions = {
  status: number | null
  code: string
  details?: unknown
  requestId?: string | null
  retryAfter?: string | null
  cause?: unknown
}

export class ApiError extends Error {
  readonly status: number | null
  readonly code: string
  readonly details: unknown
  readonly requestId: string | null
  readonly retryAfter: string | null

  constructor(message: string, options: ApiErrorOptions) {
    super(message, { cause: options.cause })
    this.name = 'ApiError'
    this.status = options.status
    this.code = options.code
    this.details = options.details
    this.requestId = options.requestId ?? null
    this.retryAfter = options.retryAfter ?? null
  }
}

export function retryAfterDeadline(header: string | null) {
  const raw = header?.trim()
  const now = Date.now()
  const deadline = raw && /^\d+$/.test(raw) ? now + Number(raw) * 1000 : Date.parse(raw ?? '')
  return Number.isFinite(deadline) && deadline > now ? deadline : undefined
}

function readErrorEnvelope(data: unknown) {
  if (!data || typeof data !== 'object' || !('error' in data)) {
    return null
  }

  const error = data.error
  if (
    !error || typeof error !== 'object' ||
    !('code' in error) || typeof error.code !== 'string' ||
    !('message' in error) || typeof error.message !== 'string'
  ) {
    return null
  }

  return {
    code: error.code,
    message: error.message,
    details: 'details' in error ? error.details : undefined,
    requestId: 'request_id' in error && typeof error.request_id === 'string'
      ? error.request_id
      : null,
  }
}

export async function apiRequest<T>(
  path: string,
  { method = 'GET', headers, json, form, signal }: ApiOptions = {},
): Promise<ApiResult<T>> {
  const base = new URL(API_PREFIX, window.location.origin)
  const url = new URL(path, base)

  if (url.origin !== base.origin || !url.pathname.startsWith(API_PREFIX)) {
    throw new TypeError('Expected a SportStore API path.')
  }

  const requestHeaders = new Headers(headers)
  requestHeaders.set('Accept', 'application/json')
  let body: string | FormData | undefined = form
  if (form) requestHeaders.delete('Content-Type')
  if (json !== undefined) {
    requestHeaders.set('Content-Type', 'application/json')
    body = JSON.stringify(json)
  }

  let response: Response
  try {
    response = await fetch(url, { method, headers: requestHeaders, body, signal })
  } catch (cause) {
    if (signal?.aborted) throw cause
    throw new ApiError('Could not reach SportStore. Check your connection and try again.', {
      status: null,
      code: 'NETWORK_ERROR',
      cause,
    })
  }

  const { status } = response
  const requestId = response.headers.get('X-Request-ID')
  if (status === 204) {
    return { status, requestId, data: undefined }
  }

  const mediaType = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
  let data: unknown
  if (mediaType === 'application/json' || mediaType?.endsWith('+json')) {
    try {
      data = await response.json()
    } catch (cause) {
      if (signal?.aborted) throw cause
      if (response.ok) {
        throw new ApiError('SportStore returned an invalid response.', {
          status, requestId, code: 'INVALID_RESPONSE', cause,
        })
      }
    }
  }

  if (!response.ok) {
    const error = readErrorEnvelope(data)
    throw new ApiError(error?.message ?? 'SportStore could not complete the request.', {
      status,
      code: error?.code ?? 'HTTP_ERROR',
      details: error?.details,
      requestId: requestId ?? error?.requestId,
      retryAfter: response.headers.get('Retry-After'),
    })
  }

  if (data === undefined) {
    throw new ApiError('SportStore returned an unexpected response.', {
      status, requestId, code: 'INVALID_RESPONSE',
    })
  }

  return { status, requestId, data: data as T }
}
