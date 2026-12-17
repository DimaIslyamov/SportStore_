import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { useAuth } from '../features/account/session'
import { Container } from '../ui/primitives'

function Header() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  function signOut() {
    logout()
    void navigate('/login', { replace: true })
  }

  return (
    <header className="site-header">
      <Container className="header-inner">
        <Link className="wordmark" to="/" aria-label="SportStore home">
          SPORT<span>STORE</span>
        </Link>
        <nav className="primary-nav" aria-label="Main navigation">
          <NavLink to="/catalog" className="nav-link">Catalog</NavLink>
          {user ? (
            <>
              <NavLink to="/account" className="nav-link">Account</NavLink>
              {user.role === 'CUSTOMER' && <NavLink to="/cart" className="nav-link">Cart</NavLink>}
              {user.role === 'MANAGER' && <NavLink to="/manager" className="nav-link">Manager</NavLink>}
              <button type="button" className="nav-link" onClick={signOut}>Logout</button>
            </>
          ) : (
            <>
              <NavLink to="/login" className="nav-link">Login</NavLink>
              <NavLink to="/register" className="nav-link">Register</NavLink>
            </>
          )}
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
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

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
