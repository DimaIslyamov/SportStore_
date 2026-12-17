import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Button, Input } from '../../ui/primitives'
import { loginPath } from '../account/return-to'
import { useAuth } from '../account/session'
import type { ProductVariant } from '../catalog/api'
import { CartReadError } from './cart-feedback'
import { cartErrorMessage, isUnconfirmedChange, MAX_CART_QUANTITY, useCart } from './cart-session'

type Feedback = { status: 'success' | 'unconfirmed' } | { status: 'error'; message: string }

export function AddToCart({ variant }: { variant: ProductVariant | undefined }) {
  const { user } = useAuth()
  const { cart, busy, readError, change } = useCart()
  const { pathname, search, hash } = useLocation()
  const navigate = useNavigate()
  const [feedback, setFeedback] = useState<Feedback>()
  const [adding, setAdding] = useState(false)

  if (user?.role === 'MANAGER') return null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!variant?.in_stock || busy || readError) return
    if (!user) {
      void navigate(loginPath(pathname + search + hash))
      return
    }

    const data = new FormData(event.currentTarget)
    const quantity = Number(data.get('quantity'))
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_CART_QUANTITY) return

    setAdding(true)
    setFeedback(undefined)
    try {
      const result = await change({ type: 'add', variant: variant.id, quantity })
      if (!result) return
      if (result.status === 'success') {
        setFeedback({ status: 'success' })
      } else if (isUnconfirmedChange(result.error)) {
        setFeedback({ status: 'unconfirmed' })
      } else {
        setFeedback({ status: 'error', message: cartErrorMessage(result.error, 'Could not add this variant to your cart.') })
      }
    } finally {
      setAdding(false)
    }
  }

  const item = cart?.items.find((item) => item.variant.id === variant?.id)
  const added = feedback?.status === 'success'
  const unconfirmed = cart && !readError
    ? `We could not confirm the add request. The cart now contains ${item?.quantity ?? 0} of this variant. Check the cart before adding more.`
    : 'We could not confirm the add request. Refresh your cart before adding more.'

  return (
    <div className="product-purchase">
      <form className="purchase-controls" onSubmit={submit}>
        <Input id="purchase-quantity" name="quantity" label="Quantity" type="number"
          required min={1} max={MAX_CART_QUANTITY} step={1} defaultValue={1}
          disabled={!variant?.in_stock || busy || !!readError} />
        <Button type="submit" disabled={!variant?.in_stock || busy || !!readError}>
          {adding ? 'Adding…' : 'Add to cart'}
        </Button>
      </form>
      {feedback && (
        <div className="cart-feedback">
          <p className={added ? 'form-notice' : 'form-error'} role={added ? 'status' : 'alert'}>
            {feedback.status === 'error' ? feedback.message : added ? 'Added to your cart.' : unconfirmed}
          </p>
          {added && !readError && item?.has_sufficient_stock === false && (
            <p className="cart-stock-warning" role="status">Not enough stock for the quantity in your cart.</p>
          )}
          <Link className="text-link" to="/cart">View cart <span aria-hidden="true">→</span></Link>
        </div>
      )}
      <CartReadError />
    </div>
  )
}
