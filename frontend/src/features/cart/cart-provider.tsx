import { useCallback, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../account/session'
import { CartContext } from './cart-session'
import type { Cart, CartAction } from './cart-session'

function CustomerCart({ children }: { children: ReactNode }) {
  const { user, request } = useAuth()
  const isCustomer = user?.role === 'CUSTOMER'
  const lock = useRef(false)
  const needsReload = useRef(false)
  const [cart, setCart] = useState<Cart | null>(null)
  const [readError, setReadError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  const readLatest = useCallback(async () => {
    try {
      const { data } = await request<Cart>('cart/')
      if (!data) throw new Error('Expected the shopping cart.')
      needsReload.current = false
      setCart(data)
      setReadError(null)
    } catch (error) {
      needsReload.current = true
      setReadError(error)
    }
  }, [request])

  const reload = useCallback(async () => {
    if (!isCustomer || lock.current) return
    lock.current = true
    setBusy(true)
    try {
      await readLatest()
    } finally {
      lock.current = false
      setBusy(false)
    }
  }, [isCustomer, readLatest])

  async function change(action: CartAction) {
    if (!isCustomer || lock.current || needsReload.current) return null
    lock.current = true
    setBusy(true)
    try {
      try {
        switch (action.type) {
          case 'add':
            await request('cart/items/', {
              method: 'POST', json: { variant: action.variant, quantity: action.quantity },
            })
            break
          case 'quantity':
            await request(`cart/items/${action.id}/`, { method: 'PATCH', json: { quantity: action.quantity } })
            break
          case 'remove':
            await request(`cart/items/${action.id}/`, { method: 'DELETE' })
            break
        }
      } catch (error) {
        // A failed response can leave the outcome unknown. Only repeat the read.
        await readLatest()
        return { status: 'error' as const, error }
      }
      await readLatest()
      return { status: 'success' as const }
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  return (
    <CartContext.Provider value={{ cart, busy, readError, reload, change }}>
      {children}
    </CartContext.Provider>
  )
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  return <CustomerCart key={user?.id ?? 'guest'}>{children}</CustomerCart>
}
