import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { usePageTitle } from '../../app/page-title'
import { Button, Container } from '../../ui/primitives'
import { EmptyState, LoadingState } from '../../ui/states'
import { FormError } from '../account/account-ui'
import { fieldError } from '../account/form-data'

const sections = ['Categories', 'Brands', 'Products', 'Orders']

export function ManagerLayout() {
  return (
    <Container className="storefront-page manager-page">
      <nav className="manager-nav" aria-label="Manager navigation">
        <NavLink end to="/manager">Dashboard</NavLink>
        {sections.map((section) => <NavLink key={section} to={`/manager/${section.toLowerCase()}`}>{section}</NavLink>)}
      </nav>
      <Outlet />
    </Container>
  )
}

export function ManagerTitle({ title }: { title: string }) {
  usePageTitle(title)
  return <h1 className="page-title cart-title">{title}</h1>
}

export function ManagerDashboard() {
  return (
    <>
      <ManagerTitle title="Manager Dashboard" />
      <ul className="manager-dashboard">
        {sections.map((section) => <li key={section}><Link className="account-panel" to={`/manager/${section.toLowerCase()}`}>
          {section} <span aria-hidden="true">→</span>
        </Link></li>)}
      </ul>
    </>
  )
}

export function ManagerError({ error, fallback, retry }: { error: unknown; fallback: string; retry?: () => void }) {
  return (
    <div className="manager-stack">
      <FormError error={error} fallback={fallback} />
      {retry && <Button className="button-secondary" onClick={retry}>Try again</Button>}
    </div>
  )
}

export function ManagerRead<T>({ state, retry, empty, children }: {
  state: { status: 'loading' } | { status: 'error'; error: unknown } | { status: 'success'; data: T }
  retry: () => void; empty?: string; children: (data: T) => ReactNode
}) {
  if (state.status === 'loading') return <LoadingState />
  if (state.status === 'error') return <ManagerError error={state.error} fallback="Could not load these records." retry={retry} />
  if (empty && Array.isArray(state.data) && state.data.length === 0) return <EmptyState title={empty} />
  return children(state.data)
}

type Field = { label: string; name: string; error: unknown }

export function ManagerSelect({ label, name, error, children, ...props }: Field & ComponentPropsWithoutRef<'select'>) {
  const message = fieldError(error, name)
  const descriptionId = `${props.id ?? name}-error`
  return <div className="field">
    <label htmlFor={props.id ?? name}>{label}</label>
    <select id={name} {...props} name={name} className="input" aria-invalid={!!message} aria-describedby={message ? descriptionId : undefined}>
      {children}
    </select>
    {message && <span className="field-error" id={descriptionId}>{message}</span>}
  </div>
}

export function ManagerDescription({ error, value }: { error: unknown; value?: string }) {
  const message = fieldError(error, 'description')
  return <div className="field">
    <label htmlFor="manager-description">Description</label>
    <textarea id="manager-description" name="description" className="input" rows={3} defaultValue={value}
      aria-invalid={!!message} aria-describedby={message ? 'manager-description-error' : undefined} />
    {message && <span id="manager-description-error" className="field-error">{message}</span>}
  </div>
}

export function ActiveField({ error, active = true, id = 'manager-active' }: { error: unknown; active?: boolean; id?: string }) {
  const message = fieldError(error, 'is_active')
  return <div>
    <label className="manager-check">
      <input type="checkbox" name="is_active" defaultChecked={active}
        aria-invalid={!!message} aria-describedby={message ? `${id}-error` : undefined} /> Active
    </label>
    {message && <span id={`${id}-error`} className="field-error">{message}</span>}
  </div>
}

export function ActionFeedback({ action, fallback }: { action: { error: unknown; notice: string }; fallback: string }) {
  return <>
    <FormError error={action.error} fallback={fallback} />
    {action.notice && <p className="form-notice" role="status">{action.notice}</p>}
  </>
}
