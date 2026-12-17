import { useState } from 'react'
import { Link } from 'react-router'
import type { Product, ProductImage } from './api'

export function formatPrice(amount: string, currency: string) {
  return new Intl.NumberFormat('en-GB', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
  }).format(Number(amount))
}

export function ProductPhoto({
  image,
  alt,
  eager = false,
}: {
  image: ProductImage | null
  alt: string
  eager?: boolean
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const url = image?.image_url

  if (!url || !/^https?:\/\//i.test(url) || failedUrl === url) {
    return <span className="photo-placeholder">No photo available</span>
  }

  return (
    <img
      src={url}
      alt={image.alt_text || alt}
      loading={eager ? 'eager' : 'lazy'}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(url)}
    />
  )
}

export function StockStatus({ inStock }: { inStock: boolean }) {
  return (
    <span className="stock-status" data-available={inStock}>
      {inStock ? 'In stock' : 'Out of stock'}
    </span>
  )
}

export function ProductCard({ product }: { product: Product }) {
  return (
    <article className="product-card">
      <Link to={`/products/${encodeURIComponent(product.slug)}`} className="product-card-link">
        <div className="product-media">
          <ProductPhoto image={product.primary_image} alt={product.name} />
        </div>
        <div className="product-card-body">
          <p className="muted">{product.brand.name}</p>
          <h3><span>{product.name}</span></h3>
          <p className="card-price">From {formatPrice(product.from_price, product.currency)}</p>
          <StockStatus inStock={product.in_stock} />
        </div>
      </Link>
    </article>
  )
}
