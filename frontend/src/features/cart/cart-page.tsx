import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { usePageTitle } from '../../app/page-title'
import { Button, Container } from '../../ui/primitives'
import { EmptyState, LoadingState } from '../../ui/states'
import { useCatalogRequest } from '../catalog/api'
import type { ProductDetail } from '../catalog/api'
import { formatPrice, ProductPhoto } from '../catalog/product-card'
import { CartReadError } from './cart-feedback'
import { cartErrorMessage, isUnconfirmedChange, MAX_CART_QUANTITY, useCart } from './cart-session'
import type { CartAction, CartItem } from './cart-session'

type ItemAction = Exclude<CartAction, { type: 'add' }>

type RowProps = {
  item: CartItem
  product?: ProductDetail
  currency: string
  disabled: boolean
  onChange: (action: ItemAction) => void
}

function CartRow({ item, product, currency, disabled, onChange }: RowProps) {
  const { sku } = item.variant
  const variant = product?.variants.find((variant) => variant.id === item.variant.id)
  const titleId = `cart-title-${item.id}`

  return (
    <article className="cart-row" aria-labelledby={titleId}>
      <div className="product-media cart-photo">
        <ProductPhoto image={product?.primary_image ?? null} alt={item.product.name} />
      </div>
      <div className="cart-description">
        <h2 id={titleId}>
          {product ? <Link to={`/products/${encodeURIComponent(item.product.slug)}`}>{item.product.name}</Link> : item.product.name}
        </h2>
        <p className="muted">SKU {sku}</p>
        {!!variant?.attributes.length && (
          <dl className="cart-attributes">
            {variant.attributes.map(({ attribute, value }) => (
              <div key={attribute.id}>
                <dt>{attribute.name}</dt>
                <dd>{value}{attribute.unit && ` ${attribute.unit}`}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="cart-unit-price">{formatPrice(item.unit_price, currency)} each</p>
        <p className={item.has_sufficient_stock ? 'muted' : 'cart-stock-warning'}>
          {!item.is_available ? 'Unavailable' : item.has_sufficient_stock ? 'In stock' : 'Not enough stock for this quantity'}
        </p>
      </div>
      <div className="cart-line-controls">
        <p className="cart-line-total"><span className="sr-only">Line total </span>{formatPrice(item.line_total, currency)}</p>
        <div className="cart-stepper" role="group" aria-label={`Quantity for ${sku}`}>
          <button type="button" aria-label={`Decrease quantity for ${sku}`} disabled={disabled || item.quantity <= 1}
            onClick={() => onChange({ type: 'quantity', id: item.id, quantity: item.quantity - 1 })}>−</button>
          <output aria-label={`Quantity of ${sku}`}>{item.quantity}</output>
          <button type="button" aria-label={`Increase quantity for ${sku}`}
            disabled={disabled || !item.is_available || item.quantity >= MAX_CART_QUANTITY}
            onClick={() => onChange({ type: 'quantity', id: item.id, quantity: item.quantity + 1 })}>+</button>
        </div>
        <Button className="button-secondary cart-remove" disabled={disabled} aria-label={`Remove ${sku}`}
          onClick={() => onChange({ type: 'remove', id: item.id })}>Remove</Button>
      </div>
    </article>
  )
}

function CartProductGroup({ items, slug, ...props }: Omit<RowProps, 'item' | 'product'> & { items: CartItem[]; slug: string }) {
  const { state } = useCatalogRequest<ProductDetail>(`products/${encodeURIComponent(slug)}/`)
  const product = state.status === 'success' ? state.data : undefined
  return (
    <li className="cart-product-group">
      {items.map((item) => <CartRow key={item.id} item={item} product={product} {...props} />)}
    </li>
  )
}

export function CartPage() {
  const { cart, busy, change, reload, readError } = useCart()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [unconfirmed, setUnconfirmed] = useState(false)
  usePageTitle('Shopping cart')

  useEffect(() => {
    void reload()
  }, [reload])

  async function update(action: ItemAction) {
    setMessage('')
    setError('')
    setUnconfirmed(false)
    const result = await change(action)
    if (!result) return
    if (result.status === 'success') {
      setMessage(action.type === 'remove' ? 'Item removed.' : 'Quantity updated.')
    } else if (isUnconfirmedChange(result.error)) {
      setUnconfirmed(true)
    } else {
      setError(cartErrorMessage(result.error, 'Could not update this cart item.'))
    }
  }

  const products = new Map<string, CartItem[]>()
  for (const item of cart?.items ?? []) {
    const group = products.get(item.product.slug)
    if (group) group.push(item)
    else products.set(item.product.slug, [item])
  }

  return (
    <Container className="storefront-page cart-page">
      <div className="cart-heading">
        <h1 className="page-title cart-title">Shopping cart</h1>
        <Link className="text-link" to="/catalog"><span aria-hidden="true">←</span> Continue shopping</Link>
      </div>
      {message && <p className="form-notice" role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {unconfirmed && <p className="form-error" role="alert">
        {readError
          ? 'We could not confirm the change. Refresh your cart before trying again.'
          : 'We could not confirm the change. The cart has been refreshed. Check the result before trying again.'}
      </p>}
      <CartReadError />
      {!cart && !readError && <LoadingState label="Loading your cart…" />}
      {cart && !cart.items.length && <EmptyState title="Your cart is empty.">
        <Link className="button" to="/catalog">Browse catalog <span aria-hidden="true">→</span></Link>
      </EmptyState>}
      {cart && cart.items.length > 0 && (
        <div className="cart-layout" aria-busy={busy}>
          <ul className="cart-items" aria-label="Cart items">
            {[...products].map(([slug, items]) => (
              <CartProductGroup key={slug} slug={slug} items={items} currency={cart.currency}
                disabled={busy || !!readError} onChange={(action) => void update(action)} />
            ))}
          </ul>
          <section className="cart-summary" aria-labelledby="cart-summary-title">
            <h2 id="cart-summary-title">Order summary</h2>
            <p className="muted">{cart.total_quantity} {cart.total_quantity === 1 ? 'unit' : 'units'}</p>
            <dl>
              <div>
                <dt>Subtotal</dt>
                <dd>{formatPrice(cart.subtotal, cart.currency)}</dd>
              </div>
            </dl>
            <Link className="button" to="/checkout">Proceed to checkout <span aria-hidden="true">→</span></Link>
          </section>
        </div>
      )}
    </Container>
  )
}
