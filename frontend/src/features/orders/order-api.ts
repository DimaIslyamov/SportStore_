import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import { accountError } from '../account/form-data'
import { useAuth } from '../account/session'

export type OrderSummary = {
  id: number
  order_number: string
  status: string
  currency: string
  total: string
  created_at: string
  updated_at: string
}

type OrderItem = {
  id: number
  product_name: string
  variant_description: string
  sku: string
  unit_price: string
  quantity: number
  total_price: string
}

type ShippingSnapshot = {
  first_name: string
  last_name: string
  phone: string
  country: string
  city: string
  postal_code: string
  street: string
  building: string
  apartment: string
}

export type OrderDetail = OrderSummary & {
  subtotal: string
  discount: string
  shipping_cost: string
  shipping_address: ShippingSnapshot | null
  items: OrderItem[]
}

type OrderRead<T> = { data: T } | { error: unknown } | null

export function useOrderRead<T>(path: string) {
  const { request } = useAuth()
  const [state, setState] = useState<OrderRead<T>>(null)
  const lifecycle = useRef<AbortController | null>(null)

  const load = useCallback(async (signal: AbortSignal) => {
    try {
      const { data } = await request<T>(path, { signal })
      if (!data) throw new Error('Expected order data.')
      if (!signal.aborted) setState({ data })
      return data
    } catch (error) {
      if (!signal.aborted) setState({ error })
      return null
    }
  }, [path, request])

  useEffect(() => {
    const controller = new AbortController()
    lifecycle.current = controller
    void load(controller.signal)
    return () => controller.abort()
  }, [load])

  async function reload() {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted) return null
    setState(null)
    return load(signal)
  }

  return { state, reload, lifecycle }
}

export function cancellationError(error: unknown) {
  const fallback = 'We could not confirm the cancellation.'
  const formatted = accountError(error, fallback)
  if (error instanceof ApiError) {
    switch (error.code) {
      case 'ORDER_CANNOT_BE_CANCELLED':
        return { ...formatted, message: 'This order can no longer be cancelled.' }
      case 'ORDER_NOT_FOUND':
        return { ...formatted, message: 'This order is unavailable.' }
      case 'INVENTORY_RESTORE_UNAVAILABLE':
        return { ...formatted, message: 'SportStore could not restore stock, so the order was not cancelled.' }
    }
  }
  return formatted
}
