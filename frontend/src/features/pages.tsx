import { Link } from 'react-router'
import { usePageTitle } from '../app/page-title'
import { Container } from '../ui/primitives'

function StatusPage({ title, message }: { title: string; message: string }) {
  usePageTitle(title)

  return (
    <Container className="status-page">
      <div className="status-panel">
        <h1>{title}</h1>
        <p>{message}</p>
        <Link className="button" to="/">Back to home <span aria-hidden="true">→</span></Link>
      </div>
    </Container>
  )
}

export function UpcomingPage({ title }: { title: string }) {
  return <StatusPage title={title} message="This section is coming soon." />
}

export function NotFoundPage() {
  return (
    <StatusPage
      title="Page not found"
      message="Check the address or return to the SportStore home page."
    />
  )
}

export function ForbiddenPage() {
  return <StatusPage title="Access denied" message="Your account does not have permission to open this page." />
}
