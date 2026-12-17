import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { Button, Input } from '../../ui/primitives'
import { AccountScreen, ContactFields, FormError } from './account-ui'
import { contactValues } from './form-data'
import { useAuth } from './session'

export function AccountPage() {
  const { user, logout, updateProfile } = useAuth()
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<unknown>(null)

  if (!user) return null

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    setBusy(true)
    setSaved(false)
    setError(null)
    try {
      await updateProfile(contactValues(data))
      setSaved(true)
    } catch (error) {
      setError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <AccountScreen title="Account">
      <form className="account-panel account-form" onSubmit={submit}>
        <FormError error={error} fallback="Could not save your profile. Try again." />
        {saved && <p className="form-notice" role="status">Profile updated.</p>}
        <fieldset className="account-fields" disabled={busy}
          key={JSON.stringify([user.id, user.first_name, user.last_name, user.phone])}>
          <Input id="profile-email" label="Email" type="email" value={user.email} readOnly />
          <Input id="profile-role" label="Role" value={user.role === 'CUSTOMER' ? 'Customer' : 'Manager'} readOnly />
          <ContactFields prefix="profile" values={user} error={error} />
        </fieldset>
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button>
      </form>
      <div className="account-footer account-actions">
        {user.role === 'CUSTOMER' && <Link className="inline-link" to="/account/addresses">Address book</Link>}
        {user.role === 'CUSTOMER' && <Link className="inline-link" to="/account/orders">My Orders</Link>}
        <button className="inline-link" type="button" onClick={logout}>Sign out</button>
      </div>
    </AccountScreen>
  )
}
