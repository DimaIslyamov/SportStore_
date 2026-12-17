import { Link } from 'react-router'
import { usePageTitle } from '../../app/page-title'
import { Button, Container } from '../../ui/primitives'
import { EmptyState, LoadingState } from '../../ui/states'
import { FormError } from '../account/account-ui'
import { formatPrice } from '../catalog/product-card'
import { useOrderRead } from './order-api'
import type { OrderSummary } from './order-api'
import { OrderDate, OrderStatus } from './order-status'

export function OrderRows({ orders, base, label }: { orders: OrderSummary[]; base: string; label: string }) {
  return (
    <ul className="orders-list" aria-label={label}>
      {orders.map((order) => (
        <li className="account-panel order-row" key={order.id}>
          <div>
            <h2>{order.order_number}</h2>
            <p className="muted"><OrderDate date={order.created_at} /></p>
          </div>
          <OrderStatus status={order.status} />
          <p className="order-total">{formatPrice(order.total, order.currency)}</p>
          <Link className="text-link" to={`${base}/${order.id}`}>
            View order <span className="sr-only">{order.order_number}</span><span aria-hidden="true">→</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function MyOrdersPage() {
  usePageTitle('My Orders')
  const { state, reload } = useOrderRead<OrderSummary[]>('orders/')
  const orders = state && 'data' in state ? state.data : null

  return (
    <Container className="storefront-page orders-page">
      <h1 className="page-title cart-title">My Orders</h1>
      {!state && <LoadingState label="Loading your orders…" />}
      {state && 'error' in state && <div className="account-panel orders-panel">
        <FormError error={state.error} fallback="Could not load your orders. Try again." />
        <Button className="button-secondary" onClick={() => void reload()}>Try again</Button>
      </div>}
      {orders && (orders.length > 0 ? <OrderRows orders={orders} base="/account/orders" label="Your orders" /> : <EmptyState title="You have no orders yet.">
        <Link className="button" to="/catalog">Browse catalog <span aria-hidden="true">→</span></Link>
      </EmptyState>)}
    </Container>
  )
}
