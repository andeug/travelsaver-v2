import React, { createContext, useContext, useState, useCallback, useEffect } from 'react'
import api from '../services/api'

export type UserRole = 'admin' | 'manager' | 'support' | 'analyst'

export interface User {
  id: string
  email: string
  name: string
  role: UserRole
  avatar?: string
}

export interface AuthContextType {
  user: User | null
  token: string | null
  isLoading: boolean
  isAuthenticated: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => void
  refreshToken: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('auth_token')
  })
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    // Initialize auth state from localStorage
    const storedToken = localStorage.getItem('auth_token')
    const storedUser = localStorage.getItem('auth_user')

    if (storedToken && storedUser) {
      setToken(storedToken)
      setUser(JSON.parse(storedUser))
    }

    setIsLoading(false)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    setIsLoading(true)
    try {
      const response = await api.post('/auth/login', { email, password })
      const { access_token, refresh_token: rToken, user: userData } = response.data

      const mappedUser: User = {
        id: userData.id,
        email: userData.email,
        name: userData.name,
        role: userData.role === 'super_admin' ? 'admin' : (userData.role as UserRole),
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${userData.email}`,
      }

      localStorage.setItem('auth_token', access_token)
      localStorage.setItem('refresh_token', rToken)
      localStorage.setItem('auth_user', JSON.stringify(mappedUser))

      setToken(access_token)
      setUser(mappedUser)
    } catch (error: any) {
      console.error('Login error:', error)
      throw new Error(error.response?.data?.detail || 'Login failed')
    } finally {
      setIsLoading(false)
    }
  }, [])

  const logout = useCallback(() => {
    localStorage.removeItem('auth_token')
    localStorage.removeItem('auth_user')
    setToken(null)
    setUser(null)
  }, [])

  const refreshToken = useCallback(async () => {
    try {
      // Simulated token refresh - replace with actual API call
      const newToken = 'mock_jwt_token_' + Date.now()
      localStorage.setItem('auth_token', newToken)
      setToken(newToken)
    } catch (error) {
      console.error('Token refresh error:', error)
      logout()
    }
  }, [logout])

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: !!token && !!user,
        login,
        logout,
        refreshToken,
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
