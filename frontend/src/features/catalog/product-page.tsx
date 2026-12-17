import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError } from '../../api/client'
import { usePageTitle } from '../../app/page-title'
import { Container } from '../../ui/primitives'
import { ErrorState, LoadingState } from '../../ui/states'
import { AddToCart } from '../cart/add-to-cart'
import { useCart } from '../cart/cart-session'
import { catalogErrorMessage, useCatalogRequest } from './api'
import type { AttributeValue, ProductDetail, ProductImage } from './api'
import { formatPrice, ProductPhoto, StockStatus } from './product-card'

function ProductGallery({
  images,
  primaryImage,
  name,
}: {
  images: ProductImage[]
  primaryImage: ProductImage | null
  name: string
}) {
  const [selectedImageId, setSelectedImageId] = useState(primaryImage?.id)
  const activeImage = images.find((image) => image.id === selectedImageId) ?? images[0] ?? primaryImage

  return (
    <div className="product-gallery" aria-label="Product photos">
      <div className="detail-media">
        <ProductPhoto image={activeImage} alt={name} eager />
      </div>
      {images.length > 1 && (
        <div className="gallery-thumbs">
          {images.map((image, index) => (
            <button type="button" className="gallery-thumb" key={image.id}
              aria-pressed={activeImage?.id === image.id} aria-label={`Show image ${index + 1}`}
              onClick={() => setSelectedImageId(image.id)}>
              <ProductPhoto image={image} alt="" eager />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function AttributeList({ title, values }: { title: string; values: AttributeValue[] }) {
  if (!values.length) return null

  return (
    <section className="attribute-list">
      <h2>{title}</h2>
      <dl>
        {values.map(({ attribute, value }) => (
          <div key={attribute.id}>
            <dt>{attribute.name}{attribute.unit && ` (${attribute.unit})`}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function ProductView({ product }: { product: ProductDetail }) {
  const { busy } = useCart()
  const [variantId, setVariantId] = useState(
    product.variants.find((variant) => variant.in_stock)?.id ?? product.variants[0]?.id,
  )
  const selected = product.variants.find((variant) => variant.id === variantId)

  return (
    <article className="product-detail">
      <ProductGallery images={product.images} primaryImage={product.primary_image} name={product.name} />
      <div className="product-info">
        <p className="product-byline">
          <Link className="text-link" to={`/catalog?category=${encodeURIComponent(product.category.slug)}`}>
            {product.category.name}
          </Link>
          <span aria-hidden="true">/</span>
          <Link className="text-link" to={`/catalog?brand=${encodeURIComponent(product.brand.slug)}`}>
            {product.brand.name}
          </Link>
        </p>
        <h1 className="page-title">{product.name}</h1>
        {product.description && <p className="product-description">{product.description}</p>}
        <div className="variant-panel">
          {product.variants.length > 0 && (
            <label className="field">
              Select variant
              <select className="input" value={variantId ?? ''} disabled={busy}
                onChange={(event) => setVariantId(Number(event.target.value))}>
                {product.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.sku}{variant.in_stock ? '' : ' — out of stock'}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="variant-summary" aria-live="polite">
            <p className="detail-price">{formatPrice(selected?.price ?? product.from_price, product.currency)}</p>
            <StockStatus inStock={selected?.in_stock ?? product.in_stock} />
          </div>
          {selected && <AttributeList title="Variant details" values={selected.attributes} />}
          <AddToCart key={selected?.id ?? 'unavailable'} variant={selected} />
        </div>
        <AttributeList title="Product specifications" values={product.attributes} />
      </div>
    </article>
  )
}

export function ProductDetailPage() {
  const { slug = '' } = useParams()
  const { state, retry } = useCatalogRequest<ProductDetail>(`products/${encodeURIComponent(slug)}/`)
  const notFound = state.status === 'error' && state.error instanceof ApiError && state.error.status === 404
  usePageTitle(state.status === 'success' ? state.data.name : notFound ? 'Product not found' : 'Product')

  return (
    <Container className="storefront-page detail-page">
      <Link className="text-link" to="/catalog"><span aria-hidden="true">←</span> Back to catalog</Link>
      {state.status === 'loading' && <LoadingState label="Loading product…" />}
      {state.status === 'success' && <ProductView key={state.data.id} product={state.data} />}
      {state.status === 'error' && (
        notFound
          ? <div className="status-panel">
              <h1>Product not found</h1>
              <p>This product may have been removed from the catalog.</p>
              <Link className="button" to="/catalog">View catalog <span aria-hidden="true">→</span></Link>
            </div>
          : <ErrorState message={catalogErrorMessage(state.error, 'Could not load this product.')} onRetry={retry} />
      )}
    </Container>
  )
}
