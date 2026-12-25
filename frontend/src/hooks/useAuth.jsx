import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getMe, login as apiLogin, logout as apiLogout } from '../api/auth'
import { SESSION_EXPIRED_EVENT } from '../api/client'

const AuthContext = createContext(null)

/** The JWT lives in an HttpOnly cookie; this flag only saves guests a pointless /auth/me call. */
const SIGNED_IN_FLAG = 'pisces:signed-in'
const flag = {
  get: () => { try { return localStorage.getItem(SIGNED_IN_FLAG) === '1' } catch { return true } },
  set: (on) => {
    try {
      if (on) localStorage.setItem(SIGNED_IN_FLAG, '1')
      else localStorage.removeItem(SIGNED_IN_FLAG)
    } catch { /* storage blocked */ }
  },
}

export function AuthProvider({ children }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(flag.get)

  /** Forget the user and everything fetched for them (tablets are shared between staff). */
  const endSession = useCallback(() => {
    flag.set(false)
    setUser(null)
    queryClient.clear()
  }, [queryClient])

  useEffect(() => {
    window.addEventListener(SESSION_EXPIRED_EVENT, endSession)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, endSession)
  }, [endSession])

  useEffect(() => {
    if (!flag.get()) return
    getMe()
      .then(setUser)
      .catch((err) => { if (err.response?.status === 401) flag.set(false) })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async (email, password) => {
    await apiLogin(email, password)
    const me = await getMe()
    flag.set(true)
    queryClient.clear()
    setUser(me)
    return me
  }, [queryClient])

  const logout = useCallback(async () => {
    try {
      await apiLogout()
    } finally {
      endSession()
    }
  }, [endSession])

  /** Re-read /auth/me so changes made by a superadmin (e.g. price tier) apply without signing in again. */
  const refreshUser = useCallback(() => getMe().then(setUser).catch(() => {}), [])

  const value = useMemo(() => {
    const permissions = new Set(user?.permissions)
    return {
      user,
      loading,
      isSuperadmin: user?.role === 'superadmin',
      /** can('orders.edit') — with several names, any one of them is enough. */
      can: (...names) => names.some((name) => permissions.has(name)),
      login,
      logout,
      refreshUser,
    }
  }, [user, loading, login, logout, refreshUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
