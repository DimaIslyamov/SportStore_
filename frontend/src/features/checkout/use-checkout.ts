import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { Address } from '../account/addresses-page'
import { useAuth } from '../account/session'
import { useCart } from '../cart/cart-session'
import type { Cart } from '../cart/cart-session'
import { cartIssue, cartSignature, checkoutError, CHECKOUT_REPLAY_WINDOW, clearAttempt, readAttempt, saveAttempt } from './checkout-attempt'
import type { CheckoutAttempt } from './checkout-attempt'

const REVIEW_AFTER = 2 * 60 * 1000
const storageMessage = 'This browser could not save or recover checkout. Keep this tab open and check your order before trying again.'

export type CheckoutOrder = {
  id: number
  order_number: string
  status: string
  currency: string
  total: string
}

type CheckoutSnapshot = {
  cart: Cart
  addresses: Address[]
  latestOrder?: CheckoutOrder
  loadedAt: number
}

type CheckoutRead = { snapshot: CheckoutSnapshot } | { error: unknown } | null

function readSavedCheckout(userId: number) {
  try {
    return { attempt: readAttempt(userId), storageError: false }
  } catch {
    return { attempt: null, storageError: true }
  }
}

export function useCheckout(userId: number) {
  const { request } = useAuth()
  const { reload: reloadCart } = useCart()
  const [initial] = useState(() => readSavedCheckout(userId))
  const [attempt, setAttempt] = useState(initial.attempt)
  const [storageError, setStorageError] = useState(initial.storageError)
  const [data, setData] = useState<CheckoutRead>(null)
  const [chosenAddress, setChosenAddress] = useState<number>()
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [confirmation, setConfirmation] = useState<{ order: CheckoutOrder; currentStatus: boolean }>()
  const [now, setNow] = useState(Date.now)
  const lifecycle = useRef<AbortController | null>(null)
  const lock = useRef(false)

  const load = useCallback(async (reviewOrders: boolean, signal: AbortSignal) => {
    try {
      const [cart, addressList, orders] = await Promise.all([
        request<Cart>('cart/', { signal }),
        request<Address[]>('addresses/', { signal }),
        reviewOrders ? request<CheckoutOrder[]>('orders/', { signal }) : undefined,
      ])
      if (!cart.data || !addressList.data || (reviewOrders && !orders?.data)) {
        throw new Error('Checkout information is missing.')
      }
      signal.throwIfAborted()
      const snapshot = { cart: cart.data, addresses: addressList.data, latestOrder: orders?.data?.[0], loadedAt: Date.now() }
      setData({ snapshot })
      return snapshot
    } catch (error) {
      if (!signal.aborted) setData({ error })
      return null
    }
  }, [request])

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    void load(true, controller.signal)
    return () => controller.abort()
  }, [load])

  useEffect(() => {
    if (!attempt) return
    const expiresAt = attempt.startedAt + CHECKOUT_REPLAY_WINDOW
    const retryAt = attempt.retryAt ?? 0
    const wakeAt = Math.min(expiresAt, retryAt > now ? Math.min(retryAt, now + 1000) : expiresAt)
    if (wakeAt <= now) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, wakeAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [attempt, now])

  const snapshot = data && 'snapshot' in data ? data.snapshot : null
  const addressId = attempt?.body.address_id ??
    (snapshot?.addresses.find((address) => address.id === chosenAddress) ??
      snapshot?.addresses.find((address) => address.is_default))?.id
  const tooOld = !!attempt && now >= attempt.startedAt + CHECKOUT_REPLAY_WINDOW
  const retrySeconds = Math.max(0, Math.ceil(((attempt?.retryAt ?? 0) - now) / 1000))
  const issue = snapshot ? cartIssue(snapshot.cart) : ''

  function refresh() {
    const signal = lifecycle.current?.signal
    if (!signal || lock.current) return
    setData(null)
    void load(true, signal)
  }

  async function submit() {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || lock.current || !snapshot || storageError || confirmation) return
    lock.current = true
    setBusy(true)
    setNotice('')
    try {
      let pending: CheckoutAttempt | null
      try {
        pending = readAttempt(userId)
      } catch {
        setStorageError(true)
        return
      }
      const retrying = !!pending
      const time = Date.now()
      setNow(time)
      if (pending) {
        setAttempt(pending)
        if (time >= pending.startedAt + CHECKOUT_REPLAY_WINDOW || (pending.retryAt ?? 0) > time) return
        const current = await load(true, signal)
        if (!current) return
        if (current.cart.items.length && cartSignature(current.cart) !== pending.cartSignature) {
          setNotice('Your cart changed while checkout was unresolved. Retry when the cart is empty or matches the original cart.')
          return
        }
      } else {
        if (attempt || !addressId || issue) return
        if (time - snapshot.loadedAt > REVIEW_AFTER) {
          if (await load(true, signal)) setNotice('Your cart and orders have been refreshed. Review your checkout before placing the order.')
          return
        }
        try {
          pending = { key: crypto.randomUUID(), body: { address_id: addressId }, startedAt: time,
            cartSignature: cartSignature(snapshot.cart) }
          saveAttempt(userId, pending)
        } catch {
          setStorageError(true)
          return
        }
        setAttempt(pending)
      }

      let order: CheckoutOrder
      try {
        if (Date.now() >= pending.startedAt + CHECKOUT_REPLAY_WINDOW) {
          setNow(Date.now())
          return
        }
        const result = await request<CheckoutOrder>('orders/checkout/', {
          method: 'POST', headers: { 'Idempotency-Key': pending.key }, json: pending.body, signal,
        })
        const response = result.data
        if (result.status !== 201 || !response || !Number.isSafeInteger(response.id) || response.id < 1 ||
            !response.order_number || !response.status || typeof response.total !== 'string' || !response.currency) {
          throw new ApiError('SportStore returned an incomplete checkout response.', {
            status: result.status, code: 'INVALID_RESPONSE', requestId: result.requestId,
          })
        }
        order = response
      } catch (error) {
        if (signal.aborted) return
        const failure = checkoutError(error)
        setNotice(failure.message)
        if (failure.kind === 'pending') {
          if (failure.retryAt) {
            const updated = { ...pending, retryAt: failure.retryAt }
            try {
              saveAttempt(userId, updated)
              setAttempt(updated)
              setNow(Date.now())
            } catch {
              setStorageError(true)
            }
          }
          await load(true, signal)
          return
        }

        const latest = await load(failure.kind === 'conflict', signal)
        if (signal.aborted || (failure.kind === 'conflict' && !latest)) return
        try {
          clearAttempt(userId, pending)
          setAttempt(null)
        } catch {
          setStorageError(true)
        }
        return
      }

      if (signal.aborted) return
      try {
        clearAttempt(userId, pending)
        setAttempt(null)
      } catch {
        setStorageError(true)
      }
      const refreshCart = reloadCart()
      if (retrying) {
        try {
          const detail = await request<CheckoutOrder>(`orders/${order.id}/`, { signal })
          if (detail.data?.status) {
            order = { ...order, status: detail.data.status }
            if (!signal.aborted) setConfirmation({ order, currentStatus: true })
          } else if (!signal.aborted) {
            setConfirmation({ order, currentStatus: false })
          }
        } catch {
          if (!signal.aborted) setConfirmation({ order, currentStatus: false })
        }
      } else {
        setConfirmation({ order, currentStatus: true })
      }
      await refreshCart
    } finally {
      lock.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  return { data, snapshot, attempt, addressId, setChosenAddress, notice, busy, confirmation, issue,
    tooOld, retrySeconds, storageError: storageError ? storageMessage : '', refresh, submit }
}
