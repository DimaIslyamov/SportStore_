import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { useAuth } from '../account/session'
import type { CheckoutOrder } from '../checkout/use-checkout'
import { clearPaymentAttempt, paymentError, readPaymentAttempt, savePaymentAttempt } from './payment-attempt'
import type { PaymentAttempt, PaymentOutcome } from './payment-attempt'

const paymentStatuses = ['PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'] as const

export type Payment = {
  id: number
  order: number
  status: (typeof paymentStatuses)[number]
  amount: string
  currency: string
}

type OrderRead = { order: CheckoutOrder } | { error: unknown } | null

function savedPayment(userId: number, orderId: number) {
  try {
    return { attempt: readPaymentAttempt(userId, orderId), storageError: false }
  } catch {
    return { attempt: null, storageError: true }
  }
}

export function usePayment(userId: number, orderId: number) {
  const { request } = useAuth()
  const [initial] = useState(() => savedPayment(userId, orderId))
  const [attempt, setAttempt] = useState(initial.attempt)
  const [storageError, setStorageError] = useState(initial.storageError)
  const [read, setRead] = useState<OrderRead>(null)
  const [choice, setChoice] = useState<PaymentOutcome>('success')
  const [receipt, setReceipt] = useState<{ payment: Payment; orderNumber: string }>()
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now)
  const lifecycle = useRef<AbortController | null>(null)
  const lock = useRef(false)
  const orderPath = `orders/${orderId}/`

  const loadOrder = useCallback(async (signal: AbortSignal) => {
    try {
      const { data } = await request<CheckoutOrder>(orderPath, { signal })
      if (!data || data.id !== orderId || !data.order_number || !data.status ||
          typeof data.total !== 'string' || !data.currency) throw new Error('Expected the current order.')
      if (!signal.aborted) setRead({ order: data })
    } catch (error) {
      if (!signal.aborted) setRead({ error })
    }
  }, [orderId, orderPath, request])

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    void loadOrder(controller.signal)
    return () => controller.abort()
  }, [loadOrder])

  useEffect(() => {
    const retryAt = attempt?.retryAt ?? 0
    if (retryAt <= now) return
    const timer = window.setTimeout(() => setNow(Date.now()), Math.max(0, Math.min(1000, retryAt - Date.now())))
    return () => window.clearTimeout(timer)
  }, [attempt?.retryAt, now])

  const order = read && 'order' in read ? read.order : null
  const payment = receipt?.payment
  const retrySeconds = Math.max(0, Math.ceil(((attempt?.retryAt ?? 0) - now) / 1000))
  const canStart = order?.status === 'PENDING' && payment?.status !== 'SUCCESS' && payment?.status !== 'REFUNDED'

  function refresh() {
    const signal = lifecycle.current?.signal
    if (!signal || lock.current) return
    setRead(null)
    void loadOrder(signal)
  }

  async function submit() {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || lock.current || !order || storageError) return
    lock.current = true
    setBusy(true)
    setMessage('')
    try {
      let pending: PaymentAttempt | null
      try {
        pending = readPaymentAttempt(userId, orderId)
        if (pending) {
          setAttempt(pending)
          const time = Date.now()
          setNow(time)
          if ((pending.retryAt ?? 0) > time) return
        } else {
          if (attempt || !canStart) return
          pending = { key: crypto.randomUUID(), body: { outcome: choice } }
          savePaymentAttempt(userId, orderId, pending)
          setAttempt(pending)
        }
      } catch {
        setStorageError(true)
        return
      }

      setReceipt(undefined)
      function finishAttempt() {
        try {
          if (pending) clearPaymentAttempt(userId, orderId, pending)
          setAttempt(null)
        } catch {
          setStorageError(true)
        }
      }

      let result: Payment
      try {
        const { data, status, requestId } = await request<Payment>(`${orderPath}payments/`, {
          method: 'POST', headers: { 'Idempotency-Key': pending.key }, json: pending.body, signal,
        })
        if ((status !== 200 && status !== 201) || !data || data.order !== orderId ||
            !Number.isSafeInteger(data.id) || data.id < 1 || !paymentStatuses.includes(data.status) ||
            typeof data.amount !== 'string' || !data.currency) {
          throw new ApiError('SportStore returned an incomplete payment response.', {
            status, code: 'INVALID_RESPONSE', requestId,
          })
        }
        result = data
      } catch (error) {
        if (signal.aborted) return
        const failure = paymentError(error)
        setMessage(failure.message)
        if (failure.terminal) {
          finishAttempt()
        } else if (failure.retryAt) {
          const updated = { ...pending, retryAt: failure.retryAt }
          try {
            savePaymentAttempt(userId, orderId, updated)
            setAttempt(updated)
            setNow(Date.now())
          } catch {
            setStorageError(true)
          }
        }
        await loadOrder(signal)
        return
      }

      if (signal.aborted) return
      if (result.status !== 'PENDING') finishAttempt()
      // A replay's Payment describes the original result. Only GET shows the current order.
      setRead(null)
      setReceipt({ payment: result, orderNumber: order.order_number })
      await loadOrder(signal)
    } finally {
      lock.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  return { read, order, orderNumber: order?.order_number ?? receipt?.orderNumber,
    choice: attempt?.body.outcome ?? choice, setChoice, attempt, payment,
    busy, canStart, message, retrySeconds, storageError, refresh, submit }
}
