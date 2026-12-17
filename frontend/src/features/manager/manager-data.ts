import { useRef, useState } from 'react'
import type { CatalogReference, ProductDetail, ProductVariant } from '../catalog/api'

export type BrandRecord = CatalogReference & { description: string; is_active: boolean }
export type CategoryRecord = BrandRecord & { parent: number | null }
export type ProductRecord = BrandRecord & { category: number; brand: number }
export type VariantRecord = { id: number; sku: string; price: string; is_active: boolean; barcode?: string | null }
export type Inventory = { variant: number; quantity: number }

export const MAX_QUANTITY = 2147483647

export function productRecord(detail: ProductDetail): ProductRecord {
  const { id, name, slug, description, category, brand } = detail
  return { id, name, slug, description, category: category.id, brand: brand.id, is_active: true }
}

export function variantRecord({ id, sku, price }: ProductVariant): VariantRecord {
  return { id, sku, price, is_active: true }
}

export function changedFields<T extends object>(before: Partial<T>, after: T) {
  const patch: Partial<T> = {}
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (before[key] !== after[key]) patch[key] = after[key]
  }
  return patch
}

export function useManagerAction() {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const [notice, setNotice] = useState('')

  async function run(task: () => Promise<string>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError(null)
    setNotice('')
    try {
      setNotice(await task())
    } catch (error) {
      setError(error)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }

  function reset() {
    setError(null)
    setNotice('')
  }

  return { busy, error, notice, run, reset }
}
