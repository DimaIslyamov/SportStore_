import { Link, useSearchParams } from 'react-router'
import { Button, Input } from '../../ui/primitives'
import { EmptyState } from '../../ui/states'
import { textValue } from '../account/form-data'
import { useCatalogRequest } from '../catalog/api'
import type { ProductPage } from '../catalog/api'
import { formatPrice } from '../catalog/product-card'
import { ManagerRead, ManagerTitle } from './manager-ui'

export function ManagerProducts() {
  const [params, setParams] = useSearchParams()
  const search = params.get('search') ?? ''
  const requestedPage = Number(params.get('page') ?? 1)
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const query = new URLSearchParams({ page: String(page) })
  if (search) query.set('search', search)
  const { state, retry } = useCatalogRequest<ProductPage>(`products/?${query}`)

  function pageLink(n: number) {
    const next = new URLSearchParams(query)
    if (n === 1) next.delete('page')
    else next.set('page', String(n))
    return `/manager/products?${next}`
  }

  return <>
    <div className="cart-heading">
      <ManagerTitle title="Products" />
      <Link className="button" to="/manager/products/new">New product</Link>
    </div>
    <p className="muted">Only active products with active variants in active categories and brands appear here.</p>
    <form className="manager-search" role="search" onSubmit={(event) => {
      event.preventDefault()
      const value = textValue(new FormData(event.currentTarget), 'search').trim()
      setParams(value ? { search: value } : {})
    }}>
      <Input key={search} id="manager-product-search" type="search" name="search" label="Search products" defaultValue={search} maxLength={100} />
      <Button type="submit">Search</Button>
    </form>
    <ManagerRead state={state} retry={retry}>{(data) => data.results.length > 0 ? (
      <>
        <p className="muted">{data.count} {data.count === 1 ? 'product' : 'products'}</p>
        <ul className="account-panel manager-list" aria-label="Available products">{data.results.map((product) => (
          <li key={product.id}>
            <div><strong>{product.name}</strong><p className="muted">{product.brand.name} · {product.category.name}</p></div>
            <p>{formatPrice(product.from_price, product.currency)}</p>
            <Link className="text-link" to={`/manager/products/edit/${encodeURIComponent(product.slug)}`}>
              Edit <span className="sr-only">{product.name}</span>
            </Link>
          </li>
        ))}</ul>
        {(data.previous || data.next) && <nav className="catalog-pagination" aria-label="Product pages">
          {data.previous && <Link className="button button-secondary" to={pageLink(page - 1)}>Previous</Link>}
          <span aria-current="page">Page {page}</span>
          {data.next && <Link className="button button-secondary" to={pageLink(page + 1)}>Next</Link>}
        </nav>}
      </>
    ) : <EmptyState title="No matching products." />}</ManagerRead>
  </>
}
