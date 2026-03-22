import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { authApi } from '../services/api'

export interface User {
  id: string
  email: string
  first_name: string
  last_name: string
  role: string
  is_active: boolean
  is_verified: boolean
  avatar?: string
}

export class TwoFactorRequiredError extends Error {
  tempToken: string
  method: string
  constructor(tempToken: string, method: string) {
    super('Two-factor authentication required')
    this.name = 'TwoFactorRequiredError'
    this.tempToken = tempToken
    this.method = method
  }
}

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (email: string, password: string) => Promise<void>
  verify2FA: (tempToken: string, code: string) => Promise<void>
  signup: (email: string, password: string, firstName: string, lastName: string) => Promise<void>
  socialLogin: (provider: string, idToken: string, name?: string, email?: string) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const fetchMe = useCallback(async (_token: string) => {
    try {
      const response = await authApi.me()
      const data = response.data
      const u: User = {
        id: data.id,
        email: data.email,
        first_name: data.first_name,
        last_name: data.last_name,
        role: data.role,
        is_active: data.is_active,
        is_verified: data.is_verified ?? true,
        avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${data.email}`,
      }
      setUser(u)
      localStorage.setItem('auth_user', JSON.stringify(u))
      return u
    } catch {
      localStorage.removeItem('authToken')
      localStorage.removeItem('refresh_token')
      localStorage.removeItem('auth_user')
      setUser(null)
      return null
    }
  }, [])

  useEffect(() => {
    const init = async () => {
      const token = localStorage.getItem('authToken')
      if (token) {
        await fetchMe(token)
      }
      setIsLoading(false)
    }
    init()
  }, [fetchMe])

  const login = async (email: string, password: string) => {
    setIsLoading(true)
    try {
      const response = await authApi.login(email, password)
      const data = response.data

      // Check if 2FA is required
      if (data.requires_2fa) {
        throw new TwoFactorRequiredError(data.temp_token, data.method || 'totp')
      }

      const { access_token, refresh_token } = data
      localStorage.setItem('authToken', access_token)
      localStorage.setItem('refresh_token', refresh_token)
      await fetchMe(access_token)
    } catch (error: any) {
      if (error instanceof TwoFactorRequiredError) {
        throw error // Re-throw 2FA errors as-is
      }
      throw new Error(error.response?.data?.detail || 'Login failed')
    } finally {
      setIsLoading(false)
    }
  }

  const verify2FA = async (tempToken: string, code: string) => {
    setIsLoading(true)
    try {
      const response = await authApi.validate2FA(tempToken, code)
      const { access_token, refresh_token } = response.data
      localStorage.setItem('authToken', access_token)
      localStorage.setItem('refresh_token', refresh_token)
      await fetchMe(access_token)
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Invalid verification code')
    } finally {
      setIsLoading(false)
    }
  }

  const signup = async (email: string, password: string, firstName: string, lastName: string) => {
    setIsLoading(true)
    try {
      const response = await authApi.register({ email, password, first_name: firstName, last_name: lastName })
      const { access_token, refresh_token } = response.data
      localStorage.setItem('authToken', access_token)
      localStorage.setItem('refresh_token', refresh_token)
      await fetchMe(access_token)
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || 'Registration failed')
    } finally {
      setIsLoading(false)
    }
  }

  const socialLogin = async (provider: string, idToken: string, name?: string, email?: string) => {
    setIsLoading(true)
    try {
      const response = await authApi.socialLogin(provider, idToken, name, email)
      const { access_token, refresh_token } = response.data
      localStorage.setItem('authToken', access_token)
      localStorage.setItem('refresh_token', refresh_token)
      await fetchMe(access_token)
    } catch (error: any) {
      throw new Error(error.response?.data?.detail || `${provider} sign-in failed`)
    } finally {
      setIsLoading(false)
    }
  }

  const logout = () => {
    // Fire-and-forget: notify the backend for audit trail
    authApi.logout().catch(() => {})
    localStorage.removeItem('authToken')
    localStorage.removeItem('refresh_token')
    localStorage.removeItem('auth_user')
    // Keep remember_email for UX (user can still see their email on login)
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        verify2FA,
        signup,
        socialLogin,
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
