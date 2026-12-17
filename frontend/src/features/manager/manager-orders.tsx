import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { Button } from '../../ui/primitives'
import { EmptyState, LoadingState } from '../../ui/states'
import { useAuth } from '../account/session'
import { OrderRows } from '../orders/my-orders-page'
import { useOrderRead } from '../orders/order-api'
import type { OrderDetail, OrderSummary } from '../orders/order-api'
import { OrderedItems, OrderShippingAddress, OrderTotals } from '../orders/order-detail-page'
import { OrderDate, OrderStatus } from '../orders/order-status'
import { useManagerAction } from './manager-data'
import { ActionFeedback, ManagerError, ManagerTitle } from './manager-ui'

export function ManagerOrders() {
  const { state, reload } = useOrderRead<OrderSummary[]>('orders/')
  return <>
    <ManagerTitle title="Orders" />
    {!state && <LoadingState label="Loading orders…" />}
    {state && 'error' in state && <ManagerError error={state.error} fallback="Could not load orders." retry={() => void reload()} />}
    {state && 'data' in state && (state.data.length
      ? <OrderRows orders={state.data} base="/manager/orders" label="Orders" /> : <EmptyState title="No orders yet." />)}
  </>
}

const transitions: Record<string, { status: string; label: string }[]> = {
  PENDING: [{ status: 'CANCELLED', label: 'Cancel order' }],
  PAID: [{ status: 'PROCESSING', label: 'Start processing' }, { status: 'CANCELLED', label: 'Cancel order' }],
  PROCESSING: [{ status: 'SHIPPED', label: 'Mark as shipped' }],
  SHIPPED: [{ status: 'DELIVERED', label: 'Mark as delivered' }],
}

function ManagerOrderView({ id }: { id: number }) {
  const { request } = useAuth()
  const path = `orders/${id}/`
  const { state, reload, lifecycle } = useOrderRead<OrderDetail>(path)
  const action = useManagerAction()
  const [confirm, setConfirm] = useState(false)
  const order = state && 'data' in state ? state.data : null
  const available = order ? transitions[order.status] ?? [] : []
  const code = action.error instanceof ApiError ? action.error.code : null
  const fallback = code === 'INVALID_ORDER_STATUS_TRANSITION'
    ? 'That transition is no longer available. Review the current order status.'
    : code === 'INVENTORY_RESTORE_UNAVAILABLE'
      ? 'Stock could not be restored. Review the current order status.'
      : 'Could not confirm the status change. Review the current order status.'

  function change(status: string) {
    if (!available.some((entry) => entry.status === status) || (status === 'CANCELLED' && !confirm)) return
    const signal = lifecycle.current?.signal
    if (!signal || signal.aborted) return
    void action.run(async () => {
      let failure: unknown
      try {
        await request<OrderSummary>(`${path}status/`, { method: 'PATCH', json: { status }, signal })
      } catch (error) {
        failure = error
      }
      if (signal.aborted) return ''
      const refreshed = await reload()
      setConfirm(false)
      if (failure && refreshed?.status !== status) throw failure
      if (!refreshed) return 'Refresh the order to confirm its status.'
      return refreshed.status === status ? 'Order status updated.' : 'Order status refreshed.'
    })
  }

  return <>
    <div className="cart-heading"><ManagerTitle title="Order Details" /><Link className="text-link" to="/manager/orders">Back to orders</Link></div>
    <ActionFeedback action={action} fallback={fallback} />
    {!state && <LoadingState label="Loading order details…" />}
    {state && 'error' in state && <ManagerError error={state.error} fallback="Could not load this order."
      retry={action.busy ? undefined : () => void reload()} />}
    {order && <>
      <header className="account-panel order-heading">
        <div><h2>{order.order_number}</h2><p className="muted">Created <OrderDate date={order.created_at} /></p></div>
        <OrderStatus status={order.status} />
      </header>
      <div className="checkout-layout">
        <OrderedItems order={order} />
        <div className="orders-panel">
          <OrderShippingAddress address={order.shipping_address} />
          <section className="account-panel orders-panel" aria-labelledby="manager-order-summary">
            <h2 className="account-section-title" id="manager-order-summary">Order summary</h2>
            <OrderTotals order={order} />
            {confirm ? <div className="order-cancel-confirmation" role="group" aria-label="Confirm order cancellation">
              <p>Cancel this order?</p>
              <div className="account-actions">
                <Button disabled={action.busy} onClick={() => change('CANCELLED')}>Confirm cancellation</Button>
                <Button className="button-secondary" disabled={action.busy} onClick={() => setConfirm(false)}>Keep order</Button>
              </div>
            </div> : <div className="account-actions">{available.map(({ status, label }) => (
              <Button key={status} className={status === 'CANCELLED' ? 'button-secondary' : ''} disabled={action.busy}
                onClick={() => status === 'CANCELLED' ? setConfirm(true) : change(status)}>{label}</Button>
            ))}</div>}
          </section>
        </div>
      </div>
    </>}
  </>
}

export function ManagerOrderDetail() {
  const { id: raw = '' } = useParams()
  const id = Number(raw)
  if (!/^\d+$/.test(raw) || !Number.isSafeInteger(id) || id < 1) return <>
    <ManagerTitle title="Order unavailable" />
    <Link className="text-link" to="/manager/orders">Back to orders</Link>
  </>
  return <ManagerOrderView key={id} id={id} />
}
