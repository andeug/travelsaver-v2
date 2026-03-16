import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { authApi } from '../services/api'

export interface User {
  id: string
  email: string
  name: string
  avatar?: string
  tier: 'bronze' | 'silver' | 'gold' | 'platinum'
  walletBalance: number
  savingsGoals: number
}

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  signup: (email: string, password: string, name: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    const storedUser = localStorage.getItem('auth_user')
    const storedToken = localStorage.getItem('authToken')
    if (storedToken && storedUser) {
      setUser(JSON.parse(storedUser))
    }
    setIsLoading(false)
  }, [])

  const login = async (email: string, password: string) => {
    setIsLoading(true)
    try {
      const response = await authApi.login(email, password)
      const { access_token, refresh_token, user: userData } = response.data

      const mappedUser: User = {
        id: userData.id,
        email: userData.email,
        name: userData.name,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${userData.email}`,
        tier: 'bronze',
        walletBalance: 0,
        savingsGoals: 0,
      }

      localStorage.setItem('authToken', access_token)
      localStorage.setItem('refresh_token', refresh_token)
      localStorage.setItem('auth_user', JSON.stringify(mappedUser))
      setUser(mappedUser)
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Login failed')
    } finally {
      setIsLoading(false)
    }
  }

  const signup = async (email: string, password: string, name: string) => {
    setIsLoading(true)
    try {
      // Signup not yet implemented in backend
      await new Promise(resolve => setTimeout(resolve, 500))
      setUser({
        id: '1',
        email,
        name,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${name}`,
        tier: 'bronze',
        walletBalance: 0,
        savingsGoals: 0,
      })
    } finally {
      setIsLoading(false)
    }
  }

  const logout = () => {
    localStorage.removeItem('authToken')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('auth_user')
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        signup,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
