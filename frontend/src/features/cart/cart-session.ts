import { createContext, useContext } from 'react'
import { ApiError } from '../../api/client'
import { accountError, fieldError } from '../account/form-data'

export const MAX_CART_QUANTITY = 999

export type CartItem = {
  id: number
  product: { id: number; slug: string; name: string }
  variant: { id: number; sku: string }
  quantity: number
  unit_price: string
  line_total: string
  is_available: boolean
  has_sufficient_stock: boolean
}

export type Cart = {
  id: number | null
  currency: string
  subtotal: string
  items_count: number
  total_quantity: number
  items: CartItem[]
}

export type CartAction =
  | { type: 'add'; variant: number; quantity: number }
  | { type: 'quantity'; id: number; quantity: number }
  | { type: 'remove'; id: number }

type CartChange = { status: 'success' } | { status: 'error'; error: unknown }

type CartSession = {
  cart: Cart | null
  busy: boolean
  readError: unknown
  reload: () => Promise<void>
  change: (action: CartAction) => Promise<CartChange | null>
}

export const CartContext = createContext<CartSession | null>(null)

export function useCart() {
  const session = useContext(CartContext)
  if (!session) throw new Error('Cart provider is missing.')
  return session
}

export function isUnconfirmedChange(error: unknown) {
  return !(error instanceof ApiError) || error.code === 'NETWORK_ERROR' ||
    error.code === 'INVALID_RESPONSE' || (error.status !== null && error.status >= 500)
}

export function cartErrorMessage(error: unknown, fallback: string) {
  const formatted = accountError(error, fallback)
  let message = formatted.message
  if (error instanceof ApiError) {
    if (error.status === 404) message = fallback
    if (error.code === 'VALIDATION_ERROR') {
      message = fieldError(error, 'quantity') ?? fieldError(error, 'variant') ?? fallback
    }
  }
  return formatted.requestId ? `${message} Request ID: ${formatted.requestId}` : message
}
