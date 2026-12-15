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

type InputProps = ComponentPropsWithoutRef<'input'> & { id: string; label: string }

export function Input({ id, label, className = '', ...props }: InputProps) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className={`input ${className}`} {...props} />
    </div>
  )
}
