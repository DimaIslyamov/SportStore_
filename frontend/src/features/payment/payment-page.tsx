import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { usePageTitle } from '../../app/page-title'
import { Button, Container } from '../../ui/primitives'
import { LoadingState } from '../../ui/states'
import { FormError } from '../account/account-ui'
import { useAuth } from '../account/session'
import { formatPrice } from '../catalog/product-card'
import { usePayment } from './use-payment'

function CustomerPayment({ userId, orderId }: { userId: number; orderId: number }) {
  const state = usePayment(userId, orderId)
  const { read, order, choice, attempt, payment, canStart, busy, message, retrySeconds, storageError } = state
  const resultTitle = payment?.status === 'SUCCESS' ? 'Payment successful' :
    payment?.status === 'FAILED' ? 'Payment failed' : payment ? 'Payment result' : ''
  usePageTitle(resultTitle || 'Payment')

  const canSubmit = !!order && (canStart || !!attempt) && !busy && !storageError && retrySeconds === 0

  return (
    <Container className="storefront-page checkout-page">
      <h1 className="page-title cart-title">{resultTitle || 'Payment'}</h1>
      {message && <p className="form-error" role="alert">{message}</p>}
      {storageError && <p className="form-error" role="alert">
        This browser could not save or recover the payment attempt. Check your order before trying again.
      </p>}
      {!read && <LoadingState label="Loading current order…" />}
      {read && 'error' in read && (
        <section className="account-panel checkout-panel">
          <FormError error={read.error} fallback="Could not load the current order status. Try again." />
          {!(read.error instanceof ApiError && read.error.status === 404) && (
            <Button className="button-secondary" disabled={busy} onClick={state.refresh}>Refresh order</Button>
          )}
        </section>
      )}
      {(order || payment) && (
        <div className="checkout-layout">
          <section className="account-panel checkout-panel checkout-receipt" aria-labelledby="payment-order-details">
            <h2 className="account-section-title" id="payment-order-details">Order details</h2>
            <dl>
              {state.orderNumber && <div><dt>Order number</dt><dd>{state.orderNumber}</dd></div>}
              <div><dt>Order status</dt><dd>{order?.status ?? 'Currently unavailable'}</dd></div>
              {order && !payment && <div>
                <dt>{order.status === 'PENDING' ? 'Amount to pay' : 'Order total'}</dt>
                <dd>{formatPrice(order.total, order.currency)}</dd>
              </div>}
              {payment && <div><dt>Payment status</dt><dd>{payment.status}</dd></div>}
              {payment?.status === 'SUCCESS' && <div>
                <dt>Paid amount</dt><dd>{formatPrice(payment.amount, payment.currency)}</dd>
              </div>}
              {(payment || order) && <div><dt>Currency</dt><dd>{payment?.currency ?? order?.currency}</dd></div>}
            </dl>
            <div className="account-actions">
              <Link className="text-link" to={`/account/orders/${orderId}`}>View order <span aria-hidden="true">→</span></Link>
              <Link className="text-link" to="/catalog">Continue shopping <span aria-hidden="true">→</span></Link>
            </div>
          </section>
          {order && (
            <form className="account-panel checkout-panel" onSubmit={(event) => {
              event.preventDefault()
              if (canSubmit) void state.submit()
            }}>
              <h2 className="account-section-title">Fake Payment</h2>
              <p>This is a demo payment. No real money is charged.</p>
              {(canStart || attempt) ? (
                <>
                  {attempt && <p className="form-notice" role="status">
                    A payment attempt is saved. Retry it with the original scenario to retrieve its result.
                  </p>}
                  {retrySeconds > 0 && <p className="muted">You can retry in {retrySeconds} seconds.</p>}
                  <fieldset className="checkout-addresses" disabled={busy || !!attempt || storageError}>
                    <legend className="sr-only">Payment scenario</legend>
                    <label className="checkout-address">
                      <input type="radio" name="payment-outcome" checked={choice === 'success'}
                        onChange={() => state.setChoice('success')} />
                      <span>Successful payment</span>
                    </label>
                    <label className="checkout-address">
                      <input type="radio" name="payment-outcome" checked={choice === 'failed'}
                        onChange={() => state.setChoice('failed')} />
                      <span>Failed payment</span>
                    </label>
                  </fieldset>
                  <Button type="submit" disabled={!canSubmit}>
                    {busy ? 'Checking payment…' : attempt ? 'Retry payment' : 'Pay now'}
                  </Button>
                </>
              ) : <p className="muted">This order is no longer payable.</p>}
            </form>
          )}
        </div>
      )}
    </Container>
  )
}

export function PaymentPage() {
  const { user } = useAuth()
  const { orderId: rawId = '' } = useParams()
  const orderId = Number(rawId)
  if (!/^\d+$/.test(rawId) || !Number.isSafeInteger(orderId) || orderId < 1) {
    return (
      <Container className="status-page">
        <div className="status-panel">
          <h1>Order unavailable</h1>
          <p>Check the order address and try again.</p>
          <Link className="button" to="/catalog">Continue shopping <span aria-hidden="true">→</span></Link>
        </div>
      </Container>
    )
  }
  return user ? <CustomerPayment key={`${user.id}:${orderId}`} userId={user.id} orderId={orderId} /> : null
}
