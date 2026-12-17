import type { ComponentPropsWithoutRef } from 'react'

export function Container({ className = '', ...props }: ComponentPropsWithoutRef<'div'>) {
  return <div className={`container-shell ${className}`} {...props} />
}

export function Button({
  className = '',
  type = 'button',
  ...props
}: ComponentPropsWithoutRef<'button'>) {
  return <button className={`button ${className}`} type={type} {...props} />
}

type InputProps = ComponentPropsWithoutRef<'input'> & { id: string; label: string; error?: string }

export function Input({ id, label, className = '', error, ...props }: InputProps) {
  const describedBy = [props['aria-describedby'], error ? `${id}-error` : undefined]
    .filter(Boolean).join(' ') || undefined
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className={`input ${className}`} {...props}
        aria-invalid={error ? true : props['aria-invalid']} aria-describedby={describedBy} />
      {error && <span className="field-error" id={`${id}-error`}>{error}</span>}
    </div>
  )
}
