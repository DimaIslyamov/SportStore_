import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { ApiError, apiRequest } from '../../api/client'
import { Button, Input } from '../../ui/primitives'
import { AccountScreen, ContactFields, FormError } from './account-ui'
import { contactValues, fieldError, textValue } from './form-data'
import { accountReturnTo } from './return-to'
import { useAuth } from './session'

export function LoginPage() {
  const { user, login } = useAuth()
  const [params] = useSearchParams()
  const destination = accountReturnTo(params.get('next'))
  const registerLink = params.has('next') ? `/register?${new URLSearchParams({ next: destination })}` : '/register'
  const [error, setError] = useState<unknown>(null)
  const submission = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => () => submission.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submission.current) return
    const data = new FormData(event.currentTarget)
    const controller = new AbortController()
    submission.current = controller
    setError(null)
    setBusy(true)
    try {
      await login({ email: textValue(data, 'email'), password: textValue(data, 'password') }, controller.signal)
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof ApiError && error.status === 401
        ? new ApiError('Email or password is incorrect.', {
          status: 401, code: 'INVALID_CREDENTIALS', requestId: error.requestId,
        }) : error)
    } finally {
      submission.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  if (user) return <Navigate to={destination} replace />

  return (
    <AccountScreen title="Sign in">
      <form className="account-panel account-form" onSubmit={submit}>
        {params.get('registered') === '1' && <p className="form-notice" role="status">Account created. You can sign in now.</p>}
        <FormError error={error} fallback="Could not sign in. Try again." />
        <fieldset className="account-fields" disabled={busy}>
          <Input id="login-email" label="Email" name="email" type="email" autoComplete="username"
            maxLength={254} required error={fieldError(error, 'email')} />
          <Input id="login-password" label="Password" name="password" type="password"
            autoComplete="current-password" maxLength={128} required error={fieldError(error, 'password')} />
        </fieldset>
        <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
      </form>
      <p className="account-footer">New to SportStore? <Link className="inline-link" to={registerLink}>Create an account</Link></p>
    </AccountScreen>
  )
}

export function RegisterPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const loginParams = new URLSearchParams()
  if (params.has('next')) loginParams.set('next', accountReturnTo(params.get('next')))
  const loginLink = loginParams.size ? `/login?${loginParams}` : '/login'
  const [error, setError] = useState<unknown>(null)
  const submission = useRef<AbortController | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => () => submission.current?.abort(), [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submission.current) return
    const data = new FormData(event.currentTarget)
    const controller = new AbortController()
    submission.current = controller
    setError(null)
    setBusy(true)
    try {
      await apiRequest('auth/register/', {
        method: 'POST', signal: controller.signal,
        json: {
          email: textValue(data, 'email'),
          ...contactValues(data),
          password: textValue(data, 'password'),
          password_confirm: textValue(data, 'password_confirm'),
        },
      })
      loginParams.set('registered', '1')
      if (!controller.signal.aborted) void navigate(`/login?${loginParams}`, { replace: true })
    } catch (error) {
      if (!controller.signal.aborted) setError(error)
    } finally {
      submission.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }

  if (user) return <Navigate to="/account" replace />

  return (
    <AccountScreen title="Create an account">
      <form className="account-panel account-form" onSubmit={submit}>
        <FormError error={error} fallback="Could not create your account. Try again." />
        <fieldset className="account-fields" disabled={busy}>
          <Input id="register-email" label="Email" name="email" type="email" autoComplete="email"
            maxLength={254} required error={fieldError(error, 'email')} />
          <ContactFields prefix="register" error={error} />
          <Input id="register-password" label="Password" name="password" type="password"
            autoComplete="new-password" minLength={8} maxLength={128} required error={fieldError(error, 'password')} />
          <Input id="register-confirm" label="Confirm password" name="password_confirm" type="password"
            autoComplete="new-password" minLength={8} maxLength={128} required error={fieldError(error, 'password_confirm')} />
        </fieldset>
        <Button type="submit" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</Button>
      </form>
      <p className="account-footer">Already registered? <Link className="inline-link" to={loginLink}>Sign in</Link></p>
    </AccountScreen>
  )
}
