import { ApiError, retryAfterDeadline } from '../../api/client'
import { accountError, fieldError } from '../account/form-data'

export type PaymentOutcome = 'success' | 'failed'

export type PaymentAttempt = {
  key: string
  body: { outcome: PaymentOutcome }
  retryAt?: number
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

function storageKey(userId: number, orderId: number) {
  return `sportstore.payment.v1.${userId}.${orderId}`
}

export function readPaymentAttempt(userId: number, orderId: number): PaymentAttempt | null {
  const stored = sessionStorage.getItem(storageKey(userId, orderId))
  if (stored === null) return null

  const value = JSON.parse(stored) as Partial<PaymentAttempt> | null
  const outcome = value?.body?.outcome
  if (!value || typeof value.key !== 'string' || !uuid.test(value.key) ||
      (outcome !== 'success' && outcome !== 'failed') ||
      (value.retryAt !== undefined && !Number.isFinite(value.retryAt))) {
    throw new Error('Invalid saved payment attempt.')
  }
  return { key: value.key, body: { outcome }, retryAt: value.retryAt }
}

export function savePaymentAttempt(userId: number, orderId: number, attempt: PaymentAttempt) {
  sessionStorage.setItem(storageKey(userId, orderId), JSON.stringify(attempt))
}

export function clearPaymentAttempt(userId: number, orderId: number, attempt: PaymentAttempt) {
  if (readPaymentAttempt(userId, orderId)?.key === attempt.key) {
    sessionStorage.removeItem(storageKey(userId, orderId))
  }
}

const terminalErrors: Record<string, string> = {
  ALREADY_PAID: 'This order has already been paid.',
  ORDER_NOT_PAYABLE: 'This order is no longer payable.',
  ORDER_NOT_FOUND: 'This order is unavailable.',
  IDEMPOTENCY_KEY_REUSED: 'The saved payment key belongs to a different outcome. Check the current order before starting another attempt.',
  VALIDATION_ERROR: 'Check the selected payment scenario and try again.',
}

export function paymentError(error: unknown) {
  const fallback = 'We could not confirm the payment result.'
  if (!(error instanceof ApiError)) return { terminal: false, message: fallback }

  const confirmedError = Object.hasOwn(terminalErrors, error.code)
  const message = confirmedError
    ? (error.code === 'VALIDATION_ERROR' ? fieldError(error, 'outcome') : undefined) ?? terminalErrors[error.code]
    : accountError(error, fallback).message

  return { terminal: confirmedError || error.status === 404,
    message: error.requestId ? `${message} Request ID: ${error.requestId}` : message,
    retryAt: retryAfterDeadline(error.retryAfter) }
}
