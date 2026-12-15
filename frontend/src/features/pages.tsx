import { useEffect } from 'react'
import { Link } from 'react-router'
import { Container } from '../ui/primitives'

export function HomePage() {
  return (
    <Container className="intro">
      <div className="intro-copy">
        <p className="intro-label">Sporting goods</p>
        <h1 className="intro-title">Built to<br />move.</h1>
        <Link className="button" to="/catalog">
          View catalog <span aria-hidden="true">→</span>
        </Link>
      </div>
      <div className="intro-photo" aria-hidden="true">
        <img src="/sportstore-running.webp" alt="" width="1199" height="1312" />
      </div>
    </Container>
  )
}

function StatusPage({ title, message }: { title: string; message: string }) {
  useEffect(() => {
    document.title = `${title} | SportStore`
    return () => {
      document.title = 'SportStore'
    }
  }, [title])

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
