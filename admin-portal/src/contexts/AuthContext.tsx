import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import api from '../services/api'

export type UserRole = 'super_admin' | 'admin' | 'support_agent' | 'content_manager' | 'data_analyst' | 'guide_manager' | 'finance_manager' | 'user'

export interface User {
  id: string
  email: string
  first_name: string
  last_name: string
  role: UserRole
  is_active: boolean
  avatar?: string
  two_factor_enabled?: boolean
}

export interface AuthContextType {
  user: User | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  isStaff: boolean
  login: (email: string, password: string) => Promise<void>
  verify2FA: (tempToken: string, code: string) => Promise<void>
  logout: () => void
}

const STAFF_ROLES: UserRole[] = ['super_admin', 'admin', 'support_agent', 'content_manager', 'data_analyst', 'guide_manager', 'finance_manager']

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('auth_token'))
  const [isLoading, setIsLoading] = useState(true)

  const fetchMe = useCallback(async (accessToken: string) => {
    try {
      const response = await api.get('/auth/me', {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      const data = response.data
      const u: User = {
        id: data.id,
        email: data.email,
        first_name: data.first_name,
        last_name: data.last_name,
        role: data.role as UserRole,
        is_active: data.is_active,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${data.email}`,
      }
      setUser(u)
      localStorage.setItem('auth_user', JSON.stringify(u))
      return u
    } catch {
      localStorage.removeItem('auth_token')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('auth_user')
      setToken(null)
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    const init = async () => {
      const storedToken = localStorage.getItem('auth_token')
      if (storedToken) {
        setToken(storedToken)
        await fetchMe(storedToken)
      }
      setIsLoading(false)
    }
    init()
  }, [fetchMe])

  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true)
    try {
      const response = await api.post('/auth/login', { email, password, client_type: 'admin' })
      const data = response.data

      // Check if 2FA is required
      if (data.requires_2fa) {
        const error = new Error('2FA_REQUIRED') as any
        error.temp_token = data.temp_token
        error.method = data.method
        throw error // finally block handles setIsLoading(false)
      }

      const { access_token, refresh_token: rToken } = data
      localStorage.setItem('auth_token', access_token)
      localStorage.setItem('refresh_token', rToken)
      setToken(access_token)

      const u = await fetchMe(access_token)
      if (!u) throw new Error('Failed to fetch user profile')
      if (!STAFF_ROLES.includes(u.role)) {
        localStorage.removeItem('auth_token')
        localStorage.removeItem('refresh_token')
        localStorage.removeItem('auth_user')
        setToken(null)
        setUser(null)
        throw new Error('Access denied. Staff account required.')
      }
    } catch (error: any) {
      if (error.message === '2FA_REQUIRED') throw error
      if (error.response?.data?.detail) {
        throw new Error(error.response.data.detail)
      }
      throw error
    } finally {
      setIsLoading(false)
    }
  }, [fetchMe])

  const verify2FA = useCallback(async (tempToken: string, code: string) => {
    setIsLoading(true)
    try {
      const response = await api.post('/auth/2fa/validate', { temp_token: tempToken, code })
      const { access_token, refresh_token: rToken } = response.data

      localStorage.setItem('auth_token', access_token)
      localStorage.setItem('refresh_token', rToken)
      setToken(access_token)

      const u = await fetchMe(access_token)
      if (!u) throw new Error('Failed to fetch user profile')
      if (!STAFF_ROLES.includes(u.role)) {
        localStorage.removeItem('auth_token')
        localStorage.removeItem('refresh_token')
        localStorage.removeItem('auth_user')
        setToken(null)
        setUser(null)
        throw new Error('Access denied. Staff account required.')
      }
    } catch (error: any) {
      if (error.response?.data?.detail) {
        throw new Error(error.response.data.detail)
      }
      throw error
    } finally {
      setIsLoading(false)
    }
  }, [fetchMe])

  const logout = useCallback(() => {
    // Fire-and-forget: notify the backend for audit trail
    api.post('/auth/logout').catch(() => {})
    localStorage.removeItem('auth_token')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('auth_user')
    setToken(null)
    setUser(null)
  }, [])

  const isStaff = user ? STAFF_ROLES.includes(user.role) : false

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        isStaff,
        login,
        verify2FA,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider')
  }
  return context
}
