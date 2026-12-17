import { ApiError } from '../../api/client'

export const profileFields = [
  { name: 'first_name', label: 'First name', maxLength: 150, autoComplete: 'given-name' },
  { name: 'last_name', label: 'Last name', maxLength: 150, autoComplete: 'family-name' },
  { name: 'phone', label: 'Phone', maxLength: 32, autoComplete: 'tel', type: 'tel' },
] as const

export function textValue(data: FormData, name: string) {
  const value = data.get(name)
  return typeof value === 'string' ? value : ''
}

export function contactValues(data: FormData) {
  return {
    first_name: textValue(data, 'first_name'),
    last_name: textValue(data, 'last_name'),
    phone: textValue(data, 'phone'),
  }
}

export function accountError(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return { message: fallback }
  if (error.code === 'INVALID_CREDENTIALS') {
    return { message: error.message, requestId: error.requestId }
  }

  const messages = {
    401: 'Please sign in again to continue.',
    403: 'You do not have permission to do this.',
    404: 'This information is no longer available.',
    429: 'Too many requests. Wait a moment and try again.',
  } as Record<number, string>
  const message = (error.status && messages[error.status]) ||
    (error.code === 'VALIDATION_ERROR' ? 'Check the highlighted fields and try again.' : null) ||
    (error.code === 'NETWORK_ERROR' ? error.message : fallback)
  return { message, requestId: error.requestId }
}

export function fieldError(error: unknown, field: string) {
  if (!(error instanceof ApiError) || !error.details || typeof error.details !== 'object') return
  const detail = (error.details as Record<string, unknown>)[field]
  const messages = (Array.isArray(detail) ? detail : [detail])
    .filter((message): message is string => typeof message === 'string')
  if (!messages.length) return
  // Django may translate its default validators using the server language.
  return messages.some((message) => /\p{Script=Cyrillic}/u.test(message))
    ? field === 'password' ? 'Use a less common password that differs from your account details.' : 'Enter a valid value.'
    : messages.join(' ')
}
