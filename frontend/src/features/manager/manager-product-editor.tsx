import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { apiRequest } from '../../api/client'
import { Button, Input } from '../../ui/primitives'
import { fieldError, textValue } from '../account/form-data'
import { useAuth } from '../account/session'
import { useCatalogRequest } from '../catalog/api'
import type { CatalogReference, ProductDetail } from '../catalog/api'
import { changedFields, productRecord, useManagerAction } from './manager-data'
import type { ProductRecord } from './manager-data'
import { ManagerImages } from './manager-images'
import { ActionFeedback, ActiveField, ManagerDescription, ManagerRead, ManagerSelect, ManagerTitle } from './manager-ui'
import { ManagerVariants } from './manager-variants'

async function loadOptions(signal: AbortSignal) {
  const [categories, brands] = await Promise.all([
    apiRequest<CatalogReference[]>('categories/', { signal }),
    apiRequest<CatalogReference[]>('brands/', { signal }),
  ])
  if (!categories.data || !brands.data) throw new Error('Expected catalog options.')
  return { categories: categories.data, brands: brands.data }
}

function ReferenceOptions({ options, current }: { options: CatalogReference[]; current?: number }) {
  return <>
    <option value="" disabled>Select an option</option>
    {current && !options.some((entry) => entry.id === current) && <option value={current}>Current selection #{current}</option>}
    {options.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
  </>
}

function ProductForm({ product, onSave }: { product: ProductRecord | null; onSave: (data: ProductRecord) => void }) {
  const { request } = useAuth()
  const options = useCatalogRequest(loadOptions)
  const action = useManagerAction()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values = {
      name: textValue(form, 'name').trim(),
      description: textValue(form, 'description'),
      category: Number(form.get('category')),
      brand: Number(form.get('brand')),
      is_active: form.has('is_active'),
    }
    void action.run(async () => {
      const json = product ? changedFields(product, values) : { ...values, slug: textValue(form, 'slug').trim() }
      if (!Object.keys(json).length) return 'No changes to save.'
      const { data } = await request<ProductRecord>(product ? `products/${product.id}/` : 'products/', {
        method: product ? 'PATCH' : 'POST', json,
      })
      if (!data) throw new Error('Expected the saved product.')
      onSave(data)
      return product ? 'Product saved.' : 'Product created. You can now add a variant and photos.'
    })
  }

  return <form className="account-panel manager-stack" onSubmit={submit} aria-labelledby="product-edit-title">
    <h2 className="account-section-title" id="product-edit-title">Product information</h2>
    <ActionFeedback action={action} fallback="Could not save this product." />
    <ManagerRead state={options.state} retry={options.retry}>{({ categories, brands }) => (
      <fieldset className="manager-fields" disabled={action.busy} key={JSON.stringify(product)}>
        <Input id="product-name" name="name" label="Name" maxLength={200} required defaultValue={product?.name}
          error={fieldError(action.error, 'name')} />
        <Input id="product-slug" name="slug" label="Slug" maxLength={100} readOnly={!!product} required
          defaultValue={product?.slug} error={fieldError(action.error, 'slug')} />
        <ManagerSelect label="Category" name="category" required error={action.error} defaultValue={product?.category ?? ''}>
          <ReferenceOptions options={categories} current={product?.category} />
        </ManagerSelect>
        <ManagerSelect label="Brand" name="brand" required error={action.error} defaultValue={product?.brand ?? ''}>
          <ReferenceOptions options={brands} current={product?.brand} />
        </ManagerSelect>
        <div className="manager-full"><ManagerDescription error={action.error} value={product?.description} /></div>
        <ActiveField error={action.error} active={product?.is_active} />
      </fieldset>
    )}</ManagerRead>
    <Button type="submit" disabled={action.busy || options.state.status !== 'success'}>
      {action.busy ? 'Saving…' : 'Save product'}
    </Button>
  </form>
}

function ProductEditor({ detail }: { detail?: ProductDetail }) {
  const [product, setProduct] = useState<ProductRecord | null>(() => detail ? productRecord(detail) : null)
  return <>
    <div className="cart-heading">
      <ManagerTitle title={product?.name ?? 'New product'} />
      <Link className="text-link" to="/manager/products">Back to products</Link>
    </div>
    <p className="muted">A product may be hidden from the public list until it has an active variant and active category and brand. Keep this editor open to manage hidden records.</p>
    <ProductForm product={product} onSave={setProduct} />
    {product && <>
      <ManagerVariants productId={product.id} initial={detail?.variants ?? []} />
      <ManagerImages productId={product.id} slug={product.slug} initial={detail?.images ?? []} />
    </>}
  </>
}

function ExistingProduct({ slug }: { slug: string }) {
  const { state, retry } = useCatalogRequest<ProductDetail>(`products/${encodeURIComponent(slug)}/`)
  if (state.status === 'success') return <ProductEditor detail={state.data} />
  return <>
    <ManagerTitle title="Edit product" />
    <Link className="text-link" to="/manager/products">Back to products</Link>
    <ManagerRead state={state} retry={retry}>{() => null}</ManagerRead>
  </>
}

export function ManagerProductEditor() {
  const { slug } = useParams()
  return slug ? <ExistingProduct key={slug} slug={slug} /> : <ProductEditor key="new" />
}
