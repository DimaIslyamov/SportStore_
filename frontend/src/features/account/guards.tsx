import { Navigate, Outlet, useLocation } from 'react-router'
import { ForbiddenPage } from '../pages'
import { loginPath } from './return-to'
import { useAuth } from './session'
import type { Role } from './session'

export function RequireAccount({ role }: { role?: Role }) {
  const location = useLocation()
  const { user } = useAuth()
  if (!user) {
    return <Navigate to={loginPath(location.pathname + location.search + location.hash)} replace />
  }
  if (role && user.role !== role) return <ForbiddenPage />
  return <Outlet />
}
