import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { usePageTitle } from '../../app/page-title'
import { Button, Container } from '../../ui/primitives'
import { LoadingState } from '../../ui/states'
import { FormError } from '../account/account-ui'
import { useAuth } from '../account/session'
import { formatPrice } from '../catalog/product-card'
import { cancellationError, useOrderRead } from './order-api'
import type { OrderDetail, OrderSummary } from './order-api'
import { OrderDate, OrderStatus } from './order-status'

function OrderHistoryLink() {
  return <Link className="text-link" to="/account/orders"><span aria-hidden="true">←</span> Back to My Orders</Link>
}

export function OrderedItems({ order }: { order: OrderDetail }) {
  return (
    <section className="account-panel orders-panel" aria-labelledby="ordered-items">
      <h2 className="account-section-title" id="ordered-items">Order items</h2>
      <ul className="ordered-items">
        {order.items.map((item) => (
          <li key={item.id} className="ordered-item">
            <div>
              <h3>{item.product_name}</h3>
              {item.variant_description && <p>{item.variant_description}</p>}
              <p className="muted">SKU {item.sku}</p>
            </div>
            <dl className="ordered-item-prices">
              <div><dt>Quantity</dt><dd>{item.quantity}</dd></div>
              <div><dt>Unit price</dt><dd>{formatPrice(item.unit_price, order.currency)}</dd></div>
              <div><dt>Total price</dt><dd>{formatPrice(item.total_price, order.currency)}</dd></div>
            </dl>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function OrderShippingAddress({ address }: { address: OrderDetail['shipping_address'] }) {
  return (
    <section className="account-panel orders-panel" aria-labelledby="order-delivery">
      <h2 className="account-section-title" id="order-delivery">Shipping address</h2>
      {address ? (
        <address className="order-address">
          <strong>{address.first_name} {address.last_name}</strong><br />
          {address.street} {address.building}{address.apartment && ` / ${address.apartment}`}<br />
          {address.postal_code} {address.city}, {address.country}<br />
          {address.phone}
        </address>
      ) : <p>Shipping address unavailable.</p>}
    </section>
  )
}

export function OrderTotals({ order }: { order: OrderDetail }) {
  return (
    <dl className="order-totals">
      <div><dt>Subtotal</dt><dd>{formatPrice(order.subtotal, order.currency)}</dd></div>
      <div><dt>Discount</dt><dd>{formatPrice(order.discount, order.currency)}</dd></div>
      <div><dt>Shipping cost</dt><dd>{formatPrice(order.shipping_cost, order.currency)}</dd></div>
      <div className="order-total"><dt>Total</dt><dd>{formatPrice(order.total, order.currency)}</dd></div>
    </dl>
  )
}

function CustomerOrderDetail({ id }: { id: number }) {
  const { request } = useAuth()
  const { state, reload, lifecycle } = useOrderRead<OrderDetail>(`orders/${id}/`)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cancelResult, setCancelResult] = useState<{ error?: unknown } | null>(null)
  const lock = useRef(false)
  usePageTitle('Order Details')

  const order = state && 'data' in state ? state.data : null
  const canCancel = order?.status === 'PENDING' || order?.status === 'PAID'
  const cancelFailed = cancelResult && order && order.status !== 'CANCELLED'
    ? cancellationError(cancelResult.error) : null

  async function cancelOrder() {
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted || lock.current || !confirm || !canCancel) return
    lock.current = true
    setBusy(true)
    setCancelResult(null)
    try {
      let error: unknown
      try {
        const response = await request<OrderSummary>(`orders/${id}/cancel/`, { method: 'POST', json: {}, signal })
        if (response.status !== 200 || response.data?.id !== id || response.data.status !== 'CANCELLED') {
          throw new Error('Expected the cancelled order summary.')
        }
      } catch (failure) {
        error = failure
      }
      if (signal.aborted) return
      // The write may have committed even if the response was lost. Only retry the read.
      await reload()
      if (!signal.aborted) {
        setConfirm(false)
        setCancelResult({ error })
      }
    } finally {
      lock.current = false
      if (!signal.aborted) setBusy(false)
    }
  }

  return (
    <Container className="storefront-page orders-page">
      <div className="cart-heading">
        <h1 className="page-title cart-title">Order Details</h1>
        <OrderHistoryLink />
      </div>
      {cancelResult && order?.status === 'CANCELLED' && <p className="form-notice" role="status">Order cancelled.</p>}
      {cancelFailed && <div className="form-error" role="alert">
        <p>{cancelFailed.message}</p>
        {cancelFailed.requestId && <small>Request ID: {cancelFailed.requestId}</small>}
      </div>}
      {!state && <LoadingState label="Loading order details…" />}
      {state && 'error' in state && <div className="account-panel orders-panel">
        <FormError error={state.error} fallback="Could not load this order. Try again." />
        {cancelResult && <p>Refresh the order to verify the result before attempting cancellation again.</p>}
        <Button className="button-secondary" disabled={busy} onClick={() => void reload()}>Refresh order</Button>
      </div>}
      {order && (
        <>
          <header className="account-panel order-heading">
            <div>
              <h2>{order.order_number}</h2>
              <p className="muted">Created <OrderDate date={order.created_at} /></p>
            </div>
            <OrderStatus status={order.status} />
          </header>
          <div className="checkout-layout">
            <OrderedItems order={order} />
            <div className="orders-panel">
              <OrderShippingAddress address={order.shipping_address} />
              <section className="account-panel orders-panel" aria-labelledby="order-summary">
                <h2 className="account-section-title" id="order-summary">Order summary</h2>
                <OrderTotals order={order} />
                <div className="account-actions">
                  {order.status === 'PENDING' && !busy && !confirm && <Link className="button" to={`/orders/${id}/payment`}>
                    Pay now <span aria-hidden="true">→</span>
                  </Link>}
                  {canCancel && !confirm && <Button className="button-secondary" disabled={busy} onClick={() => setConfirm(true)}>
                    Cancel order
                  </Button>}
                </div>
                {canCancel && confirm && (
                  <div className="order-cancel-confirmation" role="group" aria-label="Confirm order cancellation">
                    <p>Cancel this order?</p>
                    <div className="account-actions">
                      <Button disabled={busy} onClick={() => void cancelOrder()}>
                        {busy ? 'Cancelling…' : 'Confirm cancellation'}
                      </Button>
                      <Button className="button-secondary" disabled={busy} onClick={() => setConfirm(false)}>Keep order</Button>
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </>
      )}
    </Container>
  )
}

function InvalidOrderPage() {
  usePageTitle('Order Details')
  return (
    <Container className="status-page">
      <div className="status-panel">
        <h1>Order unavailable</h1>
        <p>Check the order address and try again.</p>
        <OrderHistoryLink />
      </div>
    </Container>
  )
}

export function OrderDetailPage() {
  const { user } = useAuth()
  const { id: rawId = '' } = useParams()
  const id = Number(rawId)
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(id) || id < 1) return <InvalidOrderPage />
  return user ? <CustomerOrderDetail key={`${user.id}:${id}`} id={id} /> : null
}
