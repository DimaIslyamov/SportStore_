import type { ReactNode } from 'react'
import { usePageTitle } from '../../app/page-title'
import { Container, Input } from '../../ui/primitives'
import { accountError, fieldError, profileFields } from './form-data'
import type { ProfileFields } from './session'

export function AccountScreen({ title, children, wide = false }: {
  title: string; children: ReactNode; wide?: boolean
}) {
  usePageTitle(title)
  return (
    <Container className={`account-page${wide ? ' account-page-wide' : ''}`}>
      <h1 className="page-title account-title">{title}</h1>
      {children}
    </Container>
  )
}

export function FormError({ error, fallback }: { error: unknown; fallback: string }) {
  if (!error) return null
  const { message, requestId } = accountError(error, fallback)
  return (
    <div className="form-error" role="alert">
      <p>{message}</p>
      {fieldError(error, 'non_field_errors') && <p>{fieldError(error, 'non_field_errors')}</p>}
      {requestId && <small>Request ID: {requestId}</small>}
    </div>
  )
}

export function ContactFields({ prefix, values, error, required }: {
  prefix: string; values?: ProfileFields; error: unknown; required?: boolean
}) {
  return profileFields.map((field) => (
    <Input key={field.name} id={`${prefix}-${field.name}`} {...field} required={required}
      defaultValue={values?.[field.name]} error={fieldError(error, field.name)} />
  ))
}
