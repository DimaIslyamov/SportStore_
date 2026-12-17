import { useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError, apiRequest } from '../../api/client'
import { Button, Input } from '../../ui/primitives'
import { fieldError, textValue } from '../account/form-data'
import { useAuth } from '../account/session'
import type { ProductDetail, ProductImage } from '../catalog/api'
import { ProductPhoto } from '../catalog/product-card'
import { changedFields, MAX_QUANTITY, useManagerAction } from './manager-data'
import { ActionFeedback, ManagerError } from './manager-ui'

type ImageRefresh = 'updated' | 'hidden' | 'unavailable'

const uploadReviewMessages: Record<ImageRefresh, string> = {
  updated: 'The upload result could not be confirmed. Review the refreshed image list before trying again.',
  hidden: 'The upload result cannot be confirmed because this product is hidden from the public catalog. Make the product visible, then refresh the images before trying again.',
  unavailable: 'The upload result could not be confirmed and the image list could not be refreshed. Refresh the images before trying again.',
}

function isUncertainUpload(error: unknown) {
  if (!(error instanceof ApiError)) return true
  if (error.code === 'image_storage_unavailable') return false
  return error.code === 'NETWORK_ERROR' || error.code === 'INVALID_RESPONSE' ||
    error.status === 408 || (error.status !== null && error.status >= 500)
}

export function ManagerImages({ productId, slug, initial }: { productId: number; slug: string; initial: ProductImage[] }) {
  const { request } = useAuth()
  const [images, setImages] = useState(initial)
  const [selected, setSelected] = useState<ProductImage | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [readError, setReadError] = useState<unknown>(null)
  const [uploadReview, setUploadReview] = useState<{ result: ImageRefresh; requestId: string | null } | null>(null)
  const action = useManagerAction()
  const needsRefresh = !!uploadReview && uploadReview.result !== 'updated'
  const path = `products/${productId}/images/`
  const errorMessage = action.error instanceof ApiError && action.error.code === 'image_storage_unavailable'
    ? 'Image storage is temporarily unavailable. Try again in a moment.'
    : 'Could not save the image. Check the file or try again.'

  async function refresh(): Promise<ImageRefresh> {
    setReadError(null)
    try {
      const { data } = await apiRequest<ProductDetail>(`products/${encodeURIComponent(slug)}/`)
      if (!data || data.id !== productId || !Array.isArray(data.images)) throw new Error('Expected images for this product.')
      setImages(data.images)
      setSelected((current) => data.images.find((image) => image.id === current?.id) ?? null)
      return 'updated'
    } catch (error) {
      // Hidden products remain editable with the current write responses.
      if (error instanceof ApiError && error.status === 404) return 'hidden'
      setReadError(error)
      return 'unavailable'
    }
  }

  function choose(image: ProductImage | null) {
    setSelected(image)
    setConfirm(false)
    setUploadReview(null)
    action.reset()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (needsRefresh) return
    const fields = new FormData(event.currentTarget)
    const file = fields.get('file')
    const hasFile = file instanceof File && !!file.name
    const values = { alt_text: textValue(fields, 'alt_text'), position: Number(fields.get('position')), is_primary: fields.has('is_primary') }
    void action.run(async () => {
      setUploadReview(null)
      if (hasFile && file.size > 5 * 1024 * 1024) {
        throw new ApiError('Image exceeds the file size limit.', {
          status: null, code: 'VALIDATION_ERROR', details: { file: ['Image must not exceed 5 MiB.'] },
        })
      }
      const metadata = selected ? changedFields(selected, values) : values
      if (!hasFile && !Object.keys(metadata).length) return 'No changes to save.'
      const method = selected ? 'PATCH' : 'POST'
      const url = selected ? `${path}${selected.id}/` : path
      let image: ProductImage
      if (hasFile) {
        const form = new FormData()
        form.set('file', file)
        for (const [field, value] of Object.entries(metadata)) form.set(field, String(value))
        try {
          const { data, status, requestId } = await request<ProductImage>(url, { method, form })
          if (!Number.isSafeInteger(data?.id) || typeof data?.image_url !== 'string' || !data.image_url) {
            throw new ApiError('Expected the saved photo.', { status, requestId, code: 'INVALID_RESPONSE' })
          }
          image = data
        } catch (error) {
          if (!isUncertainUpload(error)) throw error
          const requestId = error instanceof ApiError ? error.requestId : null
          setUploadReview({ result: await refresh(), requestId })
          return ''
        }
      } else {
        const { data } = await request<ProductImage>(url, { method, json: metadata })
        if (!data) throw new Error('Expected the saved photo.')
        image = data
      }
      setImages((current) => [
        ...current.filter((entry) => entry.id !== image.id)
          .map((entry) => image.is_primary ? { ...entry, is_primary: false } : entry),
        image,
      ].sort((a, b) => a.position - b.position || a.id - b.id))
      setSelected(image)
      await refresh()
      return 'Image saved.'
    })
  }

  function remove() {
    if (!selected || !confirm) return
    const id = selected.id
    void action.run(async () => {
      await request(`${path}${id}/`, { method: 'DELETE' })
      setImages((current) => current.filter((entry) => entry.id !== id))
      setSelected(null)
      setConfirm(false)
      await refresh()
      return 'Image removed.'
    })
  }

  return <section className="manager-stack" aria-labelledby="manager-images-title">
    <h2 className="account-section-title" id="manager-images-title">Images</h2>
    <div className="manager-columns">
      <div className="account-panel manager-stack">
        <Button className="button-secondary" disabled={action.busy || needsRefresh} onClick={() => choose(null)}>New image</Button>
        {images.length ? <ul className="manager-list">{images.map((image) => <li key={image.id}>
          <div className="manager-image-thumb"><ProductPhoto image={image} alt={`Product image ${image.id}`} /></div>
          <div><strong>{image.alt_text || `Image #${image.id}`}</strong><p className="muted">Position {image.position}{image.is_primary && ' · Primary'}</p></div>
          <Button className="button-secondary" disabled={action.busy || needsRefresh} aria-label={`Edit image ${image.id}`}
            onClick={() => choose(image)}>Edit</Button>
        </li>)}</ul> : <p>No images available in this editor.</p>}
        {!!readError && !uploadReview && <ManagerError error={readError} fallback="Could not refresh the published images."
          retry={() => void action.run(async () => { await refresh(); return '' })} />}
      </div>
      <form className="account-panel manager-stack" onSubmit={submit}>
        <h3 className="account-section-title">{selected ? 'Edit image' : 'Upload image'}</h3>
        <ActionFeedback action={action} fallback={errorMessage} />
        {uploadReview && <div className="form-error" role="alert">
          <p>{uploadReviewMessages[uploadReview.result]}</p>
          {uploadReview.requestId && <span>Request ID: {uploadReview.requestId}</span>}
        </div>}
        {needsRefresh && <Button className="button-secondary" disabled={action.busy} onClick={() => {
          if (!uploadReview) return
          void action.run(async () => {
            setUploadReview({ ...uploadReview, result: await refresh() })
            return ''
          })
        }}>Refresh images</Button>}
        <fieldset className="account-fields" disabled={action.busy || confirm || needsRefresh} key={JSON.stringify(selected)}>
          <Input id="product-image-file" name="file" label={selected ? 'Replacement file (optional)' : 'Image file'} type="file"
            accept="image/jpeg,image/png,image/webp" required={!selected} error={fieldError(action.error, 'file')}
            aria-describedby="image-limits" />
          <p className="muted" id="image-limits">JPEG, PNG or WebP. Up to 5 MiB, 6,000 px per side and 20 megapixels. Static images only.</p>
          <Input id="image-alt" name="alt_text" label="Alt text" maxLength={255} defaultValue={selected?.alt_text}
            error={fieldError(action.error, 'alt_text')} />
          <Input id="image-position" name="position" label="Position" type="number" min={0} max={MAX_QUANTITY} step={1} required
            defaultValue={selected?.position ?? 0} error={fieldError(action.error, 'position')} />
          <label className="manager-check"><input type="checkbox" name="is_primary" defaultChecked={selected?.is_primary} /> Primary image</label>
          {fieldError(action.error, 'is_primary') && <p className="field-error">{fieldError(action.error, 'is_primary')}</p>}
        </fieldset>
        {confirm ? <div className="manager-stack" role="group" aria-label="Confirm image removal">
          <p>Remove this image?</p>
          <div className="account-actions">
            <Button disabled={action.busy} onClick={remove}>Confirm removal</Button>
            <Button className="button-secondary" disabled={action.busy} onClick={() => setConfirm(false)}>Keep image</Button>
          </div>
        </div> : <div className="account-actions">
          <Button type="submit" disabled={action.busy || needsRefresh}>{selected ? 'Save image' : 'Upload image'}</Button>
          {selected && <Button className="button-secondary" disabled={action.busy || needsRefresh} onClick={() => setConfirm(true)}>Remove image</Button>}
        </div>}
      </form>
    </div>
  </section>
}
