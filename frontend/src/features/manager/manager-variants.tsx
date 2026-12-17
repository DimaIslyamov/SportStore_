import { useCallback, useState } from 'react'
import type { FormEvent } from 'react'
import { Button, Input } from '../../ui/primitives'
import { fieldError, textValue } from '../account/form-data'
import { useAuth } from '../account/session'
import { useCatalogRequest } from '../catalog/api'
import type { ProductVariant } from '../catalog/api'
import { formatPrice } from '../catalog/product-card'
import { changedFields, MAX_QUANTITY, useManagerAction, variantRecord } from './manager-data'
import type { Inventory, VariantRecord } from './manager-data'
import { ActionFeedback, ActiveField, ManagerRead } from './manager-ui'

function VariantInventory({ productId, variantId }: { productId: number; variantId: number }) {
  const { request } = useAuth()
  const path = `products/${productId}/variants/${variantId}/inventory/`
  const read = useCallback(async (signal: AbortSignal) => {
    const { data } = await request<Inventory>(path, { signal })
    if (!data) throw new Error('Expected inventory data.')
    return data
  }, [path, request])
  const inventory = useCatalogRequest(read)
  const action = useManagerAction()

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const quantity = Number(new FormData(event.currentTarget).get('quantity'))
    void action.run(async () => {
      await request<Inventory>(path, { method: 'PATCH', json: { quantity } })
      inventory.retry()
      return 'Inventory saved.'
    })
  }

  return <form className="account-panel manager-stack" onSubmit={submit}>
    <h3 className="account-section-title">Inventory</h3>
    <ActionFeedback action={action} fallback="Could not update inventory." />
    <ManagerRead state={inventory.state} retry={inventory.retry}>{({ quantity }) => (
      <>
        <p>Current quantity <strong>{quantity}</strong></p>
        <Input key={quantity} id="inventory-quantity" name="quantity" label="New quantity" type="number"
          required step={1} min={0} max={MAX_QUANTITY} defaultValue={quantity} disabled={action.busy}
          error={fieldError(action.error, 'quantity')} />
        <Button type="submit" disabled={action.busy}>Save inventory</Button>
      </>
    )}</ManagerRead>
  </form>
}

function decimalPrice(input: string) {
  const [whole, cents = ''] = input.split('.')
  return `${whole.replace(/^0+(?=\d)/, '')}.${cents.padEnd(2, '0')}`
}

export function ManagerVariants({ productId, initial }: { productId: number; initial: ProductVariant[] }) {
  const { request } = useAuth()
  const [rows, setRows] = useState<VariantRecord[]>(() => initial.map(variantRecord))
  const [selected, setSelected] = useState<VariantRecord | null>(null)
  const [changeBarcode, setChangeBarcode] = useState(false)
  const action = useManagerAction()
  const unknownBarcode = selected?.barcode === undefined && selected !== null

  function choose(variant: VariantRecord | null) {
    action.reset()
    setChangeBarcode(false)
    setSelected(variant)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values: Pick<VariantRecord, 'price' | 'is_active' | 'barcode'> = {
      price: decimalPrice(textValue(form, 'price')),
      is_active: form.has('is_active'),
    }
    if (form.has('barcode')) values.barcode = textValue(form, 'barcode').trim() || null
    void action.run(async () => {
      const json = selected ? changedFields(selected, values) : { ...values, sku: textValue(form, 'sku').trim() }
      if (!Object.keys(json).length) return 'No changes to save.'
      const list = `products/${productId}/variants/`
      const { data } = await request<VariantRecord>(selected ? `${list}${selected.id}/` : list, {
        method: selected ? 'PATCH' : 'POST', json,
      })
      if (!data) throw new Error('Expected the saved variant.')
      setRows((current) => current.some((row) => row.id === data.id)
        ? current.map((row) => row.id === data.id ? data : row) : [...current, data])
      setSelected(data)
      setChangeBarcode(false)
      return 'Variant saved.'
    })
  }

  return <section className="manager-stack" aria-labelledby="product-variants-title">
    <h2 className="account-section-title" id="product-variants-title">Variants</h2>
    <div className="manager-columns">
      <div className="account-panel manager-stack">
        <Button className="button-secondary" disabled={action.busy} onClick={() => choose(null)}>New variant</Button>
        {rows.length ? <ul className="manager-list">{rows.map((variant) => <li key={variant.id}>
          <div><strong>{variant.sku}</strong><p className="muted">{formatPrice(variant.price, 'PLN')} · {variant.is_active ? 'Active' : 'Inactive'}</p></div>
          <Button className="button-secondary" disabled={action.busy} aria-label={`Edit ${variant.sku}`} onClick={() => choose(variant)}>Edit</Button>
        </li>)}</ul> : <p>No visible variants. Create a variant to set its price and inventory.</p>}
      </div>
      <div className="manager-stack">
        <form className="account-panel manager-stack" onSubmit={submit}>
          <h3 className="account-section-title">{selected ? 'Edit variant' : 'Create variant'}</h3>
          <ActionFeedback action={action} fallback="Could not save this variant." />
          <fieldset className="account-fields" disabled={action.busy} key={JSON.stringify(selected)}>
            <Input id="variant-sku" name="sku" label="SKU" required readOnly={!!selected} maxLength={64}
              defaultValue={selected?.sku} error={fieldError(action.error, 'sku')} />
            <Input id="variant-price" name="price" label="Price (PLN)" required inputMode="decimal" pattern="[0-9]+([.][0-9]{1,2})?"
              placeholder="0.00" defaultValue={selected?.price} error={fieldError(action.error, 'price')} />
            {unknownBarcode && <>
              <p className="muted">The public catalog does not expose this barcode.</p>
              <label className="manager-check"><input type="checkbox" checked={changeBarcode}
                onChange={(event) => setChangeBarcode(event.target.checked)} /> Update barcode</label>
            </>}
            {(!unknownBarcode || changeBarcode) && <Input id="variant-barcode" name="barcode" label="Barcode (optional)"
              maxLength={32} defaultValue={selected?.barcode ?? ''} error={fieldError(action.error, 'barcode')} />}
            <ActiveField id="variant-active" error={action.error} active={selected?.is_active} />
          </fieldset>
          <Button type="submit" disabled={action.busy}>{action.busy ? 'Saving…' : 'Save variant'}</Button>
        </form>
        {selected && <VariantInventory key={selected.id} productId={productId} variantId={selected.id} />}
      </div>
    </div>
  </section>
}
