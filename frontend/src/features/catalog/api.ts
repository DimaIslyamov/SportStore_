import { useEffect, useState } from 'react'
import { ApiError, apiRequest } from '../../api/client'

export type CatalogReference = {
  id: number
  name: string
  slug: string
}

export type Category = CatalogReference & { parent: number | null }
export type Brand = CatalogReference

export type ProductImage = {
  id: number
  image_url: string
  alt_text: string
  position: number
  is_primary: boolean
}

export type AttributeValue = {
  attribute: CatalogReference & { unit: string }
  value: string
}

export type ProductVariant = {
  id: number
  sku: string
  price: string
  in_stock: boolean
  attributes: AttributeValue[]
}

export type Product = {
  id: number
  name: string
  slug: string
  brand: CatalogReference
  category: CatalogReference
  from_price: string
  currency: string
  in_stock: boolean
  primary_image: ProductImage | null
}

export type ProductDetail = Product & {
  description: string
  images: ProductImage[]
  attributes: AttributeValue[]
  variants: ProductVariant[]
}

export type ProductPage = {
  count: number
  next: string | null
  previous: string | null
  results: Product[]
}

type RequestState<T> =
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: unknown }

type CatalogRequest<T> = string | ((signal: AbortSignal) => Promise<T>)

async function fetchCatalog<T>(path: string, signal: AbortSignal) {
  const { data } = await apiRequest<T>(path, { signal })
  if (data === undefined) {
    throw new Error('Expected catalog data.')
  }
  return data
}

export function useCatalogRequest<T>(request: CatalogRequest<T>) {
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<{ request: CatalogRequest<T>; attempt: number; state: RequestState<T> }>()
  const state: RequestState<T> = result?.request === request && result.attempt === attempt
    ? result.state
    : { status: 'loading' }

  useEffect(() => {
    const controller = new AbortController()

    async function load() {
      try {
        const data = typeof request === 'string'
          ? await fetchCatalog<T>(request, controller.signal)
          : await request(controller.signal)
        if (!controller.signal.aborted) {
          setResult({ request, attempt, state: { status: 'success', data } })
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult({ request, attempt, state: { status: 'error', error } })
        }
      }
    }

    void load()
    return () => controller.abort()
  }, [request, attempt])

  return { state, retry: () => setAttempt((value) => value + 1) }
}

const featuredSlugs = [
  'velocity-running-shoes',
  'core-training-t-shirt',
  'hex-dumbbells-10kg',
  'endurance-run-treadmill',
]

export async function fetchFeaturedProducts(signal: AbortSignal): Promise<Product[]> {
  const preferred = await Promise.all(featuredSlugs.map(async (slug) => {
    try {
      return await fetchCatalog<ProductDetail>(`products/${slug}/`, signal)
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null
      throw error
    }
  }))

  const available = preferred.filter((product) => product !== null)
  if (available.length === featuredSlugs.length) return available

  const { results } = await fetchCatalog<ProductPage>('products/', signal)
  const selected = new Set(available.map((product) => product.id))
  return [...available, ...results.filter((product) => !selected.has(product.id))]
    .slice(0, featuredSlugs.length)
}

export function catalogErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback

  let message = fallback
  if (error.code === 'VALIDATION_ERROR') {
    message = 'Check the catalog filters and try again.'
  } else if (error.code === 'NETWORK_ERROR') {
    message = error.message
  }

  return error.requestId ? `${message} Request ID: ${error.requestId}` : message
}
