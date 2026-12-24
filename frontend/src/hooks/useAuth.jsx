import { createContext, useCallback, useContext, useState, useEffect } from 'react'
import { getMe, login as apiLogin } from '../api/auth'
import { clearToken, getToken, setToken } from '../api/authToken'
import { SESSION_EXPIRED_EVENT } from '../api/client'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)       // null = loading or logged out
  const [loading, setLoading] = useState(true)

  // Sync React state when axios clears JWT (e.g. 401) without full-page navigation.
  useEffect(() => {
    const onExpired = () => setUser(null)
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired)
  }, [])

  // Restore session on mount when auth cookie is still valid.
  useEffect(() => {
    const token = getToken()
    if (!token) {
      setLoading(false)
      return
    }
    getMe()
      .then(setUser)
      .catch(() => {
        clearToken()
        setUser(null)
      })
      .finally(() => setLoading(false))
  }, [])

  const login = async (email, password) => {
    const { access_token } = await apiLogin(email, password)
    setToken(access_token)
    const me = await getMe()
    setUser(me)
    return me
  }

  const logout = () => {
    clearToken()
    setUser(null)
  }

  /** Re-read /auth/me so superadmin changes (e.g. price tier) apply without re-login. */
  const refreshUser = useCallback(() => {
    if (!getToken()) return Promise.resolve(null)
    return getMe().then((me) => { setUser(me); return me }).catch(() => null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
