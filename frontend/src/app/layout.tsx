import { Link, NavLink, Outlet } from 'react-router'
import { Container } from '../ui/primitives'

const primaryLinks = [
  { to: '/catalog', label: 'Catalog' },
  { to: '/account', label: 'Account' },
  { to: '/cart', label: 'Cart' },
]

function Header() {
  return (
    <header className="site-header">
      <Container className="header-inner">
        <Link className="wordmark" to="/" aria-label="SportStore home">
          SPORT<span>STORE</span>
        </Link>
        <nav className="primary-nav" aria-label="Main navigation">
          {primaryLinks.map(({ to, label }) => (
            <NavLink key={to} to={to} className="nav-link">
              {label}
            </NavLink>
          ))}
        </nav>
      </Container>
    </header>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <Container>
        <small>© SportStore</small>
      </Container>
    </footer>
  )
}

export function Layout() {
  return (
    <div className="site-layout">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <Header />
      <main className="site-main" id="main-content" tabIndex={-1}>
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}
