import { Button } from '../../ui/primitives'
import { cartErrorMessage, useCart } from './cart-session'

export function CartReadError() {
  const { busy, readError, reload } = useCart()
  if (!readError) return null

  return (
    <div className="cart-feedback">
      <p className="form-error" role="alert">
        {cartErrorMessage(readError, 'Could not load the latest cart.')}{' '}
        Refresh your cart before making more changes.
      </p>
      <Button className="button-secondary" disabled={busy} onClick={() => void reload()}>
        {busy ? 'Refreshing cart…' : 'Refresh cart'}
      </Button>
    </div>
  )
}
