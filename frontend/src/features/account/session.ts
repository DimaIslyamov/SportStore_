import { createContext, useContext } from 'react'
import type { ApiOptions, ApiResult } from '../../api/client'

export type Role = 'CUSTOMER' | 'MANAGER'

export type ProfileFields = { first_name: string; last_name: string; phone: string }

export type Profile = ProfileFields & { id: number; email: string; role: Role }

export type Credentials = { email: string; password: string }

type AuthContextValue = {
  user: Profile | null
  login: (credentials: Credentials, signal: AbortSignal) => Promise<void>
  logout: () => void
  updateProfile: (fields: ProfileFields) => Promise<void>
  request: <T>(path: string, options?: ApiOptions) => Promise<ApiResult<T>>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth() {
  const auth = useContext(AuthContext)
  if (!auth) throw new Error('Authentication provider is missing.')
  return auth
}
