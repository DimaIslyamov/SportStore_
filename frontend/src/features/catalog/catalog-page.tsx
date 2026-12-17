import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { usePageTitle } from '../../app/page-title'
import { Button, Container, Input } from '../../ui/primitives'
import { EmptyState, ErrorState, LoadingState } from '../../ui/states'
import { catalogErrorMessage, useCatalogRequest } from './api'
import type { Brand, Category, ProductPage } from './api'
import { categoryOptions, categoryTree, referenceLabels } from './categories'
import { ProductCard } from './product-card'

const queryKeys = [
  'search', 'category', 'brand', 'min_price', 'max_price', 'in_stock', 'ordering', 'page',
] as const

type FilterKey = Exclude<(typeof queryKeys)[number], 'page'>

function catalogParams(search: URLSearchParams) {
  const params = new URLSearchParams()
  for (const key of queryKeys) {
    const value = search.get(key)
    if (value) params.set(key, value)
  }
  return params
}

function priceFormValue(form: FormData, key: 'min_price' | 'max_price') {
  return String(form.get(key) ?? '').trim().replace(',', '.')
}

function PriceRange({
  min,
  max,
  onApply,
}: {
  min: string
  max: string
  onApply: (values: Partial<Record<FilterKey, string>>) => void
}) {
  const [message, setMessage] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const minimum = priceFormValue(form, 'min_price')
    const maximum = priceFormValue(form, 'max_price')

    if (minimum && maximum && Number(minimum) > Number(maximum)) {
      setMessage('Minimum price must be less than or equal to maximum price.')
      return
    }

    setMessage('')
    onApply({ min_price: minimum, max_price: maximum })
  }

  return (
    <form className="price-form" onSubmit={submit}>
      <fieldset>
        <legend>Price range (PLN)</legend>
        <div className="price-inputs">
          <Input id="price-min" name="min_price" label="Min" inputMode="decimal" defaultValue={min}
            pattern="[0-9]{1,8}([.,][0-9]{1,2})?" placeholder="0.00"
            data-active={min !== ''}
            aria-invalid={Boolean(message)} aria-describedby={message ? 'price-error' : undefined} />
          <Input id="price-max" name="max_price" label="Max" inputMode="decimal" defaultValue={max}
            pattern="[0-9]{1,8}([.,][0-9]{1,2})?" placeholder="No limit"
            data-active={max !== ''}
            aria-invalid={Boolean(message)} aria-describedby={message ? 'price-error' : undefined} />
        </div>
      </fieldset>
      {message && <p id="price-error" role="alert">{message}</p>}
      <Button type="submit" className="button-secondary">Apply price</Button>
    </form>
  )
}

function ReferenceFilter({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string
  value: string
  options: { slug: string; label: string }[]
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <label className="field">
      {label}
      <select className="input" value={value} data-active={value !== ''}
        onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        <option value="">All {label === 'Category' ? 'categories' : 'brands'}</option>
        {value && !options.some((option) => option.slug === value) && <option value={value}>{value}</option>}
        {options.map((option) => <option key={option.slug} value={option.slug}>{option.label}</option>)}
      </select>
    </label>
  )
}

function CatalogFilters({
  params,
  onChange,
}: {
  params: URLSearchParams
  onChange: (values: Partial<Record<FilterKey, string>>) => void
}) {
  const { state: categories, retry: retryCategories } = useCatalogRequest<Category[]>('categories/')
  const { state: brands, retry: retryBrands } = useCatalogRequest<Brand[]>('brands/')
  const categoryData = categories.status === 'success' ? categories.data : []
  const brandData = brands.status === 'success' ? brands.data : []
  const categoryLabels = referenceLabels(categoryData)
  const brandLabels = referenceLabels(brandData)
  const categoryChoices = categoryOptions(categoryTree(categoryData)).map(({ category, depth }) => ({
        slug: category.slug,
        label: `${'— '.repeat(depth)}${categoryLabels.get(category.id) ?? category.name}`,
      }))
  const brandChoices = brandData.map(({ id, slug, name }) => ({ slug, label: brandLabels.get(id) ?? name }))
  const min = params.get('min_price') ?? ''
  const max = params.get('max_price') ?? ''

  return (
    <aside className="catalog-filters" aria-label="Catalog filters">
      <details open>
        <summary>Filters</summary>
        <div className="filter-fields">
          {(categories.status === 'loading' || brands.status === 'loading') && <p role="status">Loading filters…</p>}
          <ReferenceFilter label="Category" value={params.get('category') ?? ''} options={categoryChoices}
            disabled={categories.status !== 'success'} onChange={(category) => onChange({ category })} />
          {categories.status === 'error' && (
            <ErrorState message={catalogErrorMessage(categories.error, 'Could not load categories.')} onRetry={retryCategories} />
          )}
          <ReferenceFilter label="Brand" value={params.get('brand') ?? ''} options={brandChoices}
            disabled={brands.status !== 'success'} onChange={(brand) => onChange({ brand })} />
          {brands.status === 'error' && (
            <ErrorState message={catalogErrorMessage(brands.error, 'Could not load brands.')} onRetry={retryBrands} />
          )}
          <label className="field">
            Availability
            <select className="input" value={params.get('in_stock') ?? ''}
              data-active={params.has('in_stock')}
              onChange={(event) => onChange({ in_stock: event.target.value })}>
              <option value="">All availability</option>
              <option value="true">In stock</option>
              <option value="false">Out of stock</option>
            </select>
          </label>
          <PriceRange key={`${min}/${max}`} min={min} max={max} onApply={onChange} />
          {params.size > 0 && <Link className="text-link" to="/catalog">Clear filters</Link>}
        </div>
      </details>
    </aside>
  )
}

function Pagination({ params, data }: { params: URLSearchParams; data: ProductPage }) {
  if (!data.next && !data.previous) return null
  const page = Number(params.get('page') ?? '1')

  function pageLink(number: number) {
    const copy = new URLSearchParams(params)
    if (number === 1) copy.delete('page')
    else copy.set('page', String(number))
    return copy.size ? `/catalog?${copy}` : '/catalog'
  }

  return (
    <nav className="catalog-pagination" aria-label="Catalog pagination">
      {data.previous && <Link className="button button-secondary" to={pageLink(page - 1)}>Previous</Link>}
      <span aria-current="page">Page {page}</span>
      {data.next && <Link className="button button-secondary" to={pageLink(page + 1)}>Next</Link>}
    </nav>
  )
}

export function CatalogPage() {
  usePageTitle('Catalog')
  const [search, setSearch] = useSearchParams()
  const params = catalogParams(search)
  const { state, retry } = useCatalogRequest<ProductPage>(params.size ? `products/?${params}` : 'products/')
  const query = params.get('search') ?? ''

  function changeFilters(values: Partial<Record<FilterKey, string>>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(values)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    next.delete('page')
    setSearch(next)
  }

  function searchProducts(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const query = new FormData(event.currentTarget).get('search')
    changeFilters({ search: String(query ?? '').trim() })
  }

  return (
    <Container className="storefront-page catalog-page">
      <div className="catalog-heading">
        <h1 className="page-title catalog-title">Catalog</h1>
        <form className="catalog-search" role="search" key={query} onSubmit={searchProducts}>
          <Input id="catalog-search" name="search" type="search" label="Search products"
            defaultValue={query} maxLength={200} placeholder="Name or description" data-active={query !== ''} />
          <Button type="submit">Search</Button>
        </form>
      </div>
      <div className="catalog-layout">
        <CatalogFilters params={params} onChange={changeFilters} />
        <section className="catalog-results" aria-label="Catalog results">
          <h2 className="sr-only">Products</h2>
          <div className="results-toolbar">
            <p aria-live="polite">
              {state.status === 'success' && `${state.data.count} ${state.data.count === 1 ? 'product' : 'products'}`}
            </p>
            <label className="sort-field">
              Sort by
              <select className="input" value={params.get('ordering') ?? 'name'}
                data-active={params.has('ordering') && params.get('ordering') !== 'name'}
                onChange={(event) => changeFilters({ ordering: event.target.value === 'name' ? '' : event.target.value })}>
                <option value="name">Name (A–Z)</option>
                <option value="price">Price (low to high)</option>
                <option value="-price">Price (high to low)</option>
              </select>
            </label>
          </div>
          {state.status === 'loading' && <LoadingState label="Loading products…" />}
          {state.status === 'error' && (
            <ErrorState message={catalogErrorMessage(state.error, 'Could not load this page of products.')} onRetry={retry} />
          )}
          {state.status === 'success' && (
            state.data.results.length
              ? <>
                  <div className="product-grid">
                    {state.data.results.map((product) => <ProductCard key={product.id} product={product} />)}
                  </div>
                  <Pagination params={params} data={state.data} />
                </>
              : <EmptyState title="No products found.">
                  {params.size > 0 && <Link className="text-link" to="/catalog">Clear filters</Link>}
                </EmptyState>
          )}
        </section>
      </div>
    </Container>
  )
}
