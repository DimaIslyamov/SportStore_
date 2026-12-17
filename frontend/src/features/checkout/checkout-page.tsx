import { Link } from 'react-router'
import { usePageTitle } from '../../app/page-title'
import { Button, Container } from '../../ui/primitives'
import { LoadingState } from '../../ui/states'
import { FormError } from '../account/account-ui'
import type { Address } from '../account/addresses-page'
import { useAuth } from '../account/session'
import type { Cart } from '../cart/cart-session'
import { formatPrice } from '../catalog/product-card'
import { useCheckout } from './use-checkout'

function DeliveryAddresses({ addresses, addressId, onSelect, disabled }: {
  addresses: Address[]; addressId?: number; onSelect: (id: number) => void; disabled: boolean
}) {
  return (
    <fieldset className="account-panel checkout-panel" disabled={disabled} aria-labelledby="checkout-addresses">
      <h2 className="account-section-title" id="checkout-addresses">Delivery address</h2>
      {addresses.length ? (
        <div className="checkout-addresses">
          {addresses.map((address) => (
            <label className="checkout-address" key={address.id}>
              <input type="radio" name="delivery-address" checked={address.id === addressId}
                onChange={() => onSelect(address.id)} />
              <span>
                <strong>{address.first_name} {address.last_name}</strong>{' '}
                {address.is_default && <span className="default-address">Default</span>}<br />
                {address.street} {address.building}{address.apartment && ` / ${address.apartment}`}<br />
                {address.postal_code} {address.city}, {address.country}<br />
                {address.phone}
              </span>
            </label>
          ))}
        </div>
      ) : <p>Add a delivery address to place an order.</p>}
      <Link className="text-link" to="/account/addresses">{addresses.length ? 'Manage addresses' : 'Open address book'} <span aria-hidden="true">→</span></Link>
    </fieldset>
  )
}

function OrderSummary({ cart }: { cart: Cart }) {
  return (
    <>
      <h2 className="account-section-title" id="checkout-summary">Order summary</h2>
      {cart.items.length > 0 ? (
        <ul className="checkout-lines" aria-label="Items in your cart">
          {cart.items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{item.product.name}</strong>
                <p className="muted">{item.variant.sku} · Quantity {item.quantity}</p>
                {(!item.is_available || !item.has_sufficient_stock) && <p className="cart-stock-warning">
                  {item.is_available ? 'Insufficient stock' : 'Unavailable'}
                </p>}
              </div>
              <span>{formatPrice(item.line_total, cart.currency)}</span>
            </li>
          ))}
        </ul>
      ) : <p>Your cart is empty.</p>}
      <dl className="checkout-subtotal">
        <div><dt>Subtotal</dt><dd>{formatPrice(cart.subtotal, cart.currency)}</dd></div>
      </dl>
    </>
  )
}

function CustomerCheckout({ userId }: { userId: number }) {
  const checkout = useCheckout(userId)
  const { data, snapshot, attempt, addressId, busy, confirmation, issue, notice, retrySeconds, storageError, tooOld } = checkout
  usePageTitle(confirmation ? 'Order confirmed' : 'Checkout')

  if (confirmation) {
    const { order, currentStatus } = confirmation
    return (
      <Container className="storefront-page checkout-page">
        <h1 className="page-title cart-title">Order confirmed</h1>
        <div className="account-panel checkout-panel checkout-receipt">
          <p className="form-notice" role="status">Your order was created.</p>
          <dl>
            <div><dt>Order number</dt><dd>{order.order_number}</dd></div>
            <div><dt>{currentStatus ? 'Status' : 'Status at checkout'}</dt><dd>{order.status}</dd></div>
            <div><dt>Total</dt><dd>{formatPrice(order.total, order.currency)}</dd></div>
          </dl>
          {!currentStatus && <p className="muted">The current order status could not be loaded.</p>}
          <div className="account-actions">
            {order.status === 'PENDING' && <Link className="button" to={`/orders/${order.id}/payment`}>
              Proceed to payment <span aria-hidden="true">→</span>
            </Link>}
            <Link className="text-link" to={`/account/orders/${order.id}`}>View order <span aria-hidden="true">→</span></Link>
            <Link className="text-link" to="/catalog">Continue shopping <span aria-hidden="true">→</span></Link>
          </div>
        </div>
      </Container>
    )
  }

  const blocked = busy || !!storageError || (attempt ? tooOld || retrySeconds > 0 : !!issue || !addressId)
  const noAddressSelected = !!snapshot?.addresses.length && !addressId

  return (
    <Container className="storefront-page checkout-page">
      <div className="cart-heading">
        <h1 className="page-title cart-title">Checkout</h1>
        <Link className="text-link" to="/cart"><span aria-hidden="true">←</span> Back to cart</Link>
      </div>
      {notice && <p className="form-error" role="alert">{notice}</p>}
      {storageError && <p className="form-error" role="alert">{storageError}</p>}
      {attempt && (
        <section className="account-panel checkout-panel" aria-labelledby="checkout-recovery">
          <h2 className="account-section-title" id="checkout-recovery">Previous checkout</h2>
          <p>{tooOld
            ? 'The replay window has expired. Check the current cart and latest order below. The previous checkout result could not be confirmed.'
            : 'A checkout may already have completed. Retry the original request to get its result, even if your cart is empty.'}</p>
          {retrySeconds > 0 && !tooOld && <p className="muted">You can retry in {retrySeconds} seconds.</p>}
        </section>
      )}
      {(attempt || notice) && snapshot?.latestOrder && <p className="muted">
        Latest order on this account · {snapshot.latestOrder.order_number} · {snapshot.latestOrder.status}
      </p>}
      {!data && <LoadingState label="Loading checkout…" />}
      {data && 'error' in data && (
        <div className="account-panel checkout-panel">
          <FormError error={data.error} fallback="Could not load checkout. Try again." />
          <Button className="button-secondary" disabled={busy} onClick={checkout.refresh}>Refresh checkout</Button>
        </div>
      )}
      {snapshot && (
        <form className="checkout-layout" onSubmit={(event) => {
          event.preventDefault()
          if (!blocked) void checkout.submit()
        }}>
          <DeliveryAddresses addresses={snapshot.addresses} addressId={addressId}
            onSelect={checkout.setChosenAddress} disabled={busy || !!attempt} />
          <section className="account-panel checkout-panel" aria-labelledby="checkout-summary">
            <OrderSummary cart={snapshot.cart} />
            {!attempt && issue && snapshot.cart.items.length > 0 && <p className="form-error" role="alert">{issue}</p>}
            {!attempt && noAddressSelected && <p className="muted">Select a delivery address to continue.</p>}
            <Button type="submit" disabled={blocked}>
              {busy ? 'Checking checkout…' : attempt ? 'Retry checkout' : 'Place order'}
            </Button>
          </section>
        </form>
      )}
    </Container>
  )
}

export function CheckoutPage() {
  const { user } = useAuth()
  return user ? <CustomerCheckout key={user.id} userId={user.id} /> : null
}
