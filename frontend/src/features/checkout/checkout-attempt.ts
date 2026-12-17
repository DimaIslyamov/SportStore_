import { ApiError } from '../../api/client'
import { accountError, fieldError } from '../account/form-data'
import type { Cart } from '../cart/cart-session'

export const CHECKOUT_REPLAY_WINDOW = 24 * 60 * 60 * 1000

export type CheckoutAttempt = {
  key: string
  body: { address_id: number }
  cartSignature: string
  startedAt: number
  retryAt?: number
}

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

function storageKey(userId: number) {
  return `sportstore.checkout.v1.${userId}`
}

export function readAttempt(userId: number): CheckoutAttempt | null {
  const stored = sessionStorage.getItem(storageKey(userId))
  if (stored === null) return null

  const value = JSON.parse(stored) as Partial<CheckoutAttempt> | null
  if (!value || typeof value.key !== 'string' || !uuid.test(value.key) ||
      typeof value.body?.address_id !== 'number' || !Number.isSafeInteger(value.body.address_id) || value.body.address_id < 1 ||
      typeof value.cartSignature !== 'string' || typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt) ||
      (value.retryAt !== undefined && !Number.isFinite(value.retryAt))) {
    throw new Error('Invalid saved checkout attempt.')
  }
  return { key: value.key, body: { address_id: value.body.address_id }, cartSignature: value.cartSignature,
    startedAt: value.startedAt, retryAt: value.retryAt }
}

export function saveAttempt(userId: number, attempt: CheckoutAttempt) {
  sessionStorage.setItem(storageKey(userId), JSON.stringify(attempt))
}

export function clearAttempt(userId: number, attempt: CheckoutAttempt) {
  if (readAttempt(userId)?.key === attempt.key) sessionStorage.removeItem(storageKey(userId))
}

export function cartSignature(cart: Cart) {
  const lines = [...cart.items].sort((a, b) => a.variant.id - b.variant.id)
  return JSON.stringify([cart.currency, cart.subtotal,
    lines.map((item) => [item.variant.id, item.quantity, item.unit_price, item.line_total])])
}

export function cartIssue(cart: Cart) {
  if (!cart.items.length) return 'Your cart is empty.'
  if (cart.items.some((item) => !item.is_available)) return 'Remove unavailable items from your cart to continue.'
  if (cart.items.some((item) => !item.has_sufficient_stock)) return 'Reduce the quantity of items with insufficient stock to continue.'
  return ''
}

const failureMessages = {
  ADDRESS_NOT_FOUND: 'That delivery address is no longer available. Choose another address.',
  EMPTY_CART: 'Your cart is empty.',
  INVALID_QUANTITY: 'Review the quantities in your cart and try again.',
  PRODUCT_UNAVAILABLE: 'An item is no longer available. Review your cart.',
  OUT_OF_STOCK: 'There is not enough stock to place this order. Review your cart.',
  CHECKOUT_DATA_INVALID: 'SportStore could not use the current product details. Review your cart.',
  AMOUNT_OUT_OF_RANGE: 'The cart amount exceeds the supported range. Review your cart.',
  IDEMPOTENCY_ATTEMPT_ABORTED: 'The previous checkout ended without an order. Review your cart before trying again.',
  VALIDATION_ERROR: 'Check the delivery address and try again.',
} as Record<string, string>

export function checkoutError(error: unknown) {
  const fallback = 'We could not confirm the checkout result.'
  if (!(error instanceof ApiError)) return { kind: 'pending', message: fallback } as const

  let kind: 'final' | 'conflict' | 'pending' = 'pending'
  let message: string
  if (error.code === 'IDEMPOTENCY_KEY_REUSED') {
    kind = 'conflict'
    message = 'The saved checkout conflicts with another request. Review your cart and orders before placing an order.'
  } else if (Object.hasOwn(failureMessages, error.code)) {
    kind = 'final'
    message = fieldError(error, 'address_id') ?? failureMessages[error.code]
  } else if (error.code === 'IDEMPOTENCY_IN_PROGRESS') {
    message = 'SportStore is still processing this checkout.'
  } else if (error.code === 'IDEMPOTENCY_RESERVATION_BUSY') {
    message = 'SportStore is still reserving this checkout. Try the same checkout again.'
  } else {
    message = accountError(error, fallback).message
  }

  const now = Date.now()
  const raw = error.retryAfter?.trim()
  const deadline = raw && /^\d+$/.test(raw) ? now + Number(raw) * 1000 : Date.parse(raw ?? '')
  const retryAt = Number.isFinite(deadline) && deadline > now ? deadline : undefined
  return { kind, message: error.requestId ? `${message} Request ID: ${error.requestId}` : message, retryAt }
}
