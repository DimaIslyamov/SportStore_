import { useCallback, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ApiError, apiRequest } from '../../api/client'
import type { ApiOptions } from '../../api/client'
import { AuthContext } from './session'
import type { Credentials, Profile, ProfileFields } from './session'

type Tokens = { access: string; refresh: string }
type Session = { tokens: Tokens; pendingRefresh?: Promise<Tokens> }

function expiredSession() {
  return new ApiError('Your session has ended. Please sign in.', {
    status: 401,
    code: 'SESSION_ENDED',
  })
}

function isUnauthorized(error: unknown) {
  return error instanceof ApiError && error.status === 401
}

function isRejectedRefresh(error: unknown) {
  return error instanceof ApiError && (
    error.status === 400 || error.status === 401 || error.status === 403 ||
    error.code === 'INVALID_RESPONSE'
  )
}

function readTokens(data: Tokens | undefined) {
  if (typeof data?.access !== 'string' || !data.access ||
      typeof data.refresh !== 'string' || !data.refresh) {
    throw new ApiError('SportStore returned an invalid session.', {
      status: null, code: 'INVALID_RESPONSE',
    })
  }
  return data
}

function sendAuthorized<T>(access: string, path: string, options?: ApiOptions) {
  const headers = new Headers(options?.headers)
  headers.set('Authorization', `Bearer ${access}`)
  return apiRequest<T>(path, { ...options, headers })
}

function refreshSession(session: Session) {
  // Refreshes belong to the session, so unmounting one caller cannot cancel them.
  session.pendingRefresh ??= apiRequest<Tokens>('auth/token/refresh/', {
    method: 'POST', json: { refresh: session.tokens.refresh },
  }).then(({ data }) => {
    session.tokens = readTokens(data)
    return session.tokens
  }).finally(() => {
    session.pendingRefresh = undefined
  })
  return session.pendingRefresh
}

async function revokeSession(session: Session) {
  try {
    // Use the rotated token if a refresh was already in progress at logout.
    await session.pendingRefresh?.catch(() => undefined)
    const revoke = () => sendAuthorized(session.tokens.access, 'auth/logout/', {
      method: 'POST', json: { refresh: session.tokens.refresh },
    })
    try {
      await revoke()
    } catch (error) {
      if (!isUnauthorized(error)) return
      await refreshSession(session)
      await revoke()
    }
  } catch {
    // Revocation is best effort. The local session has already been cleared.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const current = useRef<Session | null>(null)
  const pendingLogin = useRef<object | null>(null)
  const [user, setUser] = useState<Profile | null>(null)

  const clearSession = useCallback((session: Session) => {
    if (current.current === session) {
      current.current = null
      setUser(null)
    }
  }, [])

  const request = useCallback(async <T,>(path: string, options?: ApiOptions) => {
    const session = current.current
    if (!session) throw expiredSession()

    function verifySession() {
      options?.signal?.throwIfAborted()
      if (current.current !== session) throw expiredSession()
    }

    const initial = session.tokens
    verifySession()
    try {
      const response = await sendAuthorized<T>(initial.access, path, options)
      verifySession()
      return response
    } catch (error) {
      verifySession()
      if (!isUnauthorized(error)) throw error
    }

    let updated = session.tokens
    if (initial.access === updated.access) {
      try {
        updated = await refreshSession(session)
      } catch (error) {
        if (isRejectedRefresh(error)) clearSession(session)
        throw error
      }
    }
    verifySession()
    try {
      const response = await sendAuthorized<T>(updated.access, path, options)
      verifySession()
      return response
    } catch (error) {
      if (isUnauthorized(error) && session.tokens === updated) clearSession(session)
      throw error
    }
  }, [clearSession])

  async function login(credentials: Credentials, signal: AbortSignal) {
    const attempt = {}
    pendingLogin.current = attempt
    try {
      const result = await apiRequest<Tokens>('auth/token/', {
        method: 'POST', json: credentials, signal,
      })
      const tokens = readTokens(result.data)
      const { data } = await sendAuthorized<Profile>(tokens.access, 'users/me/', { signal })
      signal.throwIfAborted()
      if (pendingLogin.current !== attempt) throw expiredSession()
      if (!data) throw new Error('Expected the signed-in user profile.')
      current.current = { tokens }
      setUser(data)
    } finally {
      if (pendingLogin.current === attempt) pendingLogin.current = null
    }
  }

  function logout() {
    pendingLogin.current = null
    const session = current.current
    if (session) {
      clearSession(session)
      void revokeSession(session)
    }
  }

  async function updateProfile(fields: ProfileFields) {
    const session = current.current
    const { data } = await request<Profile>('users/me/', { method: 'PATCH', json: fields })
    if (data && current.current === session) setUser(data)
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, request, updateProfile }}>
      {children}
    </AuthContext.Provider>
  )
}
