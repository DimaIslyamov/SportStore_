const statusLabels: Record<string, string> = {
  PENDING: 'Pending',
  PAID: 'Paid',
  PROCESSING: 'Processing',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' })

export function OrderStatus({ status }: { status: string }) {
  return <span className="order-status" data-status={status}>{statusLabels[status] ?? status}</span>
}

export function OrderDate({ date }: { date: string }) {
  const parsed = new Date(date)
  if (!Number.isFinite(parsed.getTime())) return <span>Date unavailable</span>
  return <time dateTime={date}>{dateFormat.format(parsed)}</time>
}
