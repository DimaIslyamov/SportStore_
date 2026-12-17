import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../../api/client'
import { Button, Input } from '../../ui/primitives'
import { EmptyState, LoadingState } from '../../ui/states'
import { AccountScreen, ContactFields, FormError } from './account-ui'
import { contactValues, fieldError, textValue } from './form-data'
import { useAuth } from './session'
import type { ProfileFields } from './session'

const addressFields = [
  { name: 'country', label: 'Country', maxLength: 100, autoComplete: 'country-name' },
  { name: 'city', label: 'City', maxLength: 100, autoComplete: 'address-level2' },
  { name: 'postal_code', label: 'Postal code', maxLength: 20, autoComplete: 'postal-code' },
  { name: 'street', label: 'Street', maxLength: 255, autoComplete: 'address-line1' },
  { name: 'building', label: 'Building', maxLength: 20 },
  { name: 'apartment', label: 'Apartment (optional)', maxLength: 20, autoComplete: 'address-line2' },
] as const

type AddressFields = ProfileFields & Record<(typeof addressFields)[number]['name'], string> & { is_default: boolean }
export type Address = AddressFields & { id: number }
type AddressList = { addresses: Address[] } | { error: unknown }
type Editor = { address?: Address; error?: unknown }

function AddressForm({ editor, busy, onSave, onCancel }: {
  editor: Editor
  busy: boolean
  onSave: (fields: AddressFields) => Promise<void>
  onCancel: () => void
}) {
  const { address, error } = editor

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    void onSave({
      ...contactValues(data),
      country: textValue(data, 'country'),
      city: textValue(data, 'city'),
      postal_code: textValue(data, 'postal_code'),
      street: textValue(data, 'street'),
      building: textValue(data, 'building'),
      apartment: textValue(data, 'apartment'),
      is_default: data.has('is_default'),
    })
  }

  return (
    <form className="account-panel account-form" onSubmit={submit} aria-labelledby="address-form-title">
      <h2 className="account-section-title" id="address-form-title">{address ? 'Edit address' : 'New address'}</h2>
      <FormError error={error} fallback="Could not save this address. Try again." />
      <fieldset className="account-fields address-fields" disabled={busy}>
        <ContactFields prefix="address" values={address} error={error} required />
        {addressFields.map((field) => (
          <Input key={field.name} id={`address-${field.name}`} {...field} required={field.name !== 'apartment'}
            defaultValue={address?.[field.name]} error={fieldError(error, field.name)} />
        ))}
        <label className="address-checkbox">
          <input type="checkbox" name="is_default" defaultChecked={address?.is_default} />
          Set as default address
        </label>
      </fieldset>
      <div className="account-actions">
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save address'}</Button>
        <Button className="button-secondary" disabled={busy} onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  )
}

export function AddressesPage() {
  const { request } = useAuth()
  const [list, setList] = useState<AddressList | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [editor, setEditor] = useState<Editor | null>(null)
  const [confirmId, setConfirmId] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState<unknown>(null)

  useEffect(() => {
    const controller = new AbortController()
    void request<Address[]>('addresses/', { signal: controller.signal }).then(({ data }) => {
      if (!data) throw new Error('Expected the address list.')
      if (!controller.signal.aborted) setList({ addresses: data })
    }).catch((error: unknown) => {
      if (!controller.signal.aborted) setList({ error })
    })
    return () => controller.abort()
  }, [request, attempt])

  function reload() {
    setList(null)
    setAttempt((value) => value + 1)
  }

  function beginAction() {
    setBusy(true)
    setMessage('')
    setError(null)
  }

  async function edit(id: number) {
    if (busy) return
    beginAction()
    setConfirmId(null)
    try {
      const { data } = await request<Address>(`addresses/${id}/`)
      if (!data) throw new Error('Expected the address.')
      setEditor({ address: data })
    } catch (error) {
      setError(error)
      if (error instanceof ApiError && error.status === 404) reload()
    } finally {
      setBusy(false)
    }
  }

  async function save(fields: AddressFields) {
    if (busy || !editor) return
    const { address } = editor
    beginAction()
    setEditor({ address })
    try {
      await request(address ? `addresses/${address.id}/` : 'addresses/', {
        method: address ? 'PATCH' : 'POST', json: fields,
      })
      setEditor(null)
      setMessage(address ? 'Address updated.' : 'Address added.')
      reload()
    } catch (error) {
      if (error instanceof ApiError && error.status === 404 && address) {
        setEditor(null)
        setError(error)
        reload()
      } else {
        setEditor({ address, error })
      }
    } finally {
      setBusy(false)
    }
  }

  async function changeAddress(address: Address, action: 'delete' | 'default') {
    if (busy) return
    beginAction()
    try {
      await request(`addresses/${address.id}/`, action === 'delete'
        ? { method: 'DELETE' }
        : { method: 'PATCH', json: { is_default: true } })
      setMessage(action === 'delete' ? 'Address deleted.' : 'Default address updated.')
      setConfirmId(null)
      reload()
    } catch (error) {
      setError(error)
      reload()
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountScreen title="Address book" wide>
      <div className="account-toolbar">
        <Link className="inline-link" to="/account">Back to account</Link>
        {!editor && <Button disabled={busy || confirmId !== null} onClick={() => {
          setEditor({})
          setMessage('')
          setError(null)
        }}>Add address</Button>}
      </div>
      {message && <p className="form-notice" role="status">{message}</p>}
      <FormError error={error} fallback="Could not complete the address request. Try again." />
      {editor && <AddressForm key={editor.address?.id ?? 'new'} editor={editor} busy={busy}
        onSave={save} onCancel={() => setEditor(null)} />}
      {!list && <LoadingState label="Loading addresses…" />}
      {list && 'error' in list && (
        <div className="account-panel">
          <FormError error={list.error} fallback="Could not load addresses. Try again." />
          <Button className="button-secondary" onClick={reload}>Try again</Button>
        </div>
      )}
      {list && 'addresses' in list && (list.addresses.length ? (
        <ul className="address-grid" aria-label="Saved addresses">
          {list.addresses.map((address) => (
            <li className="account-panel address-card" key={address.id}>
              <div className="address-card-title">
                <h2>{address.first_name} {address.last_name}</h2>
                {address.is_default && <span className="default-address">Default</span>}
              </div>
              <p>{address.street} {address.building}{address.apartment && ` / ${address.apartment}`}<br />
                {address.postal_code} {address.city}<br />{address.country}</p>
              <p>{address.phone}</p>
              {confirmId === address.id ? (
                <div className="delete-confirm" role="group" aria-label="Confirm address deletion">
                  <p>Delete this address?</p>
                  <div className="account-actions">
                    <Button disabled={busy} onClick={() => void changeAddress(address, 'delete')}>Confirm delete</Button>
                    <Button className="button-secondary" disabled={busy} onClick={() => setConfirmId(null)}>Cancel</Button>
                  </div>
                </div>
              ) : (
                <div className="account-actions">
                  <button className="inline-link" type="button" disabled={busy || !!editor || confirmId !== null}
                    onClick={() => void edit(address.id)}>Edit</button>
                  {!address.is_default && <button className="inline-link" type="button"
                    disabled={busy || !!editor || confirmId !== null}
                    onClick={() => void changeAddress(address, 'default')}>Set as default</button>}
                  <button className="inline-link" type="button" disabled={busy || !!editor || confirmId !== null}
                    onClick={() => setConfirmId(address.id)}>Delete</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : <EmptyState title="No saved addresses yet." />)}
    </AccountScreen>
  )
}
