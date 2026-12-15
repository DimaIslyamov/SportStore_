import type { ReactNode } from 'react'
import { Button } from './primitives'

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state-card flex items-center gap-3" role="status">
      <span className="loading-spinner" aria-hidden="true" />
      <p>{label}</p>
    </div>
  )
}

export function EmptyState({
  title,
  children,
}: {
  title: string
  children?: ReactNode
}) {
  return (
    <div className="state-card">
      <h2 className="state-title">{title}</h2>
      {children}
    </div>
  )
}

export function ErrorState({
  message = 'Something went wrong. Please try again.',
  onRetry,
}: {
  message?: string
  onRetry?: () => void
}) {
  return (
    <div className="state-card">
      <p className="state-title" role="alert">{message}</p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  )
}
