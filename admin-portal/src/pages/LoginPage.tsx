import React, { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { MapPin, ArrowRight, Shield } from 'lucide-react'

export default function LoginPage() {
  const [email, setEmail] = useState(() => localStorage.getItem('admin_remember_email') || '')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(() => !!localStorage.getItem('admin_remember_email'))
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [show2FA, setShow2FA] = useState(false)
  const [totpCode, setTotpCode] = useState('')
  const [tempToken, setTempToken] = useState('')
  const { login, verify2FA } = useAuth()
  const navigate = useNavigate()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      if (show2FA) {
        await verify2FA(tempToken, totpCode)
        if (rememberMe) {
          localStorage.setItem('admin_remember_email', email)
        } else {
          localStorage.removeItem('admin_remember_email')
        }
        navigate('/dashboard')
      } else {
        await login(email, password)
        if (rememberMe) {
          localStorage.setItem('admin_remember_email', email)
        } else {
          localStorage.removeItem('admin_remember_email')
        }
        navigate('/dashboard')
      }
    } catch (err: any) {
      if (err.message === '2FA_REQUIRED') {
        setTempToken(err.temp_token)
        setShow2FA(true)
        setError('')
      } else {
        setError(err.message || 'Invalid credentials. Please try again.')
      }
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-700 to-primary-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="p-3 bg-white rounded-lg">
              <MapPin className="text-primary-700" size={32} />
            </div>
          </div>
          <h1 className="text-4xl font-bold text-white mb-2">TravelSaver</h1>
          <p className="text-primary-100">Staff Admin Portal v2.0</p>
        </div>

        {/* Login Card */}
        <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-2xl p-8">
          <h2 className="text-2xl font-bold text-secondary-900 dark:text-white mb-2">Admin Login</h2>
          <p className="text-secondary-600 dark:text-secondary-400 mb-8">
            Sign in to access the TravelSaver management portal
          </p>

          {error && (
            <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-400 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {show2FA ? (
              <>
                <div className="text-center mb-6">
                  <div className="mx-auto w-16 h-16 bg-primary-100 dark:bg-primary-900/30 rounded-full flex items-center justify-center mb-4">
                    <Shield className="text-primary-700" size={32} />
                  </div>
                  <h3 className="text-lg font-semibold text-secondary-900 dark:text-white">Two-Factor Authentication</h3>
                  <p className="text-sm text-secondary-600 dark:text-secondary-400 mt-1">Enter the 6-digit code from your authenticator app</p>
                </div>
                <div>
                  <input
                    type="text"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="input-field text-center text-2xl tracking-[0.5em] font-mono"
                    maxLength={6}
                    autoFocus
                    required
                  />
                </div>
                <button type="submit" disabled={isLoading || totpCode.length !== 6} className="btn-primary w-full flex items-center justify-center gap-2 mt-6">
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Verifying...
                    </>
                  ) : (
                    <>Verify Code</>
                  )}
                </button>
                <button type="button" onClick={() => { setShow2FA(false); setTotpCode(''); setTempToken(''); }} className="w-full text-center text-sm text-primary-700 hover:text-primary-800 mt-4">
                  &larr; Back to login
                </button>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-2">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@travelsaver.com"
                    className="input-field"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-2">
                    Password
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="input-field"
                    required
                  />
                </div>

                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-sm cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-300 dark:border-secondary-600 text-primary-700"
                    />
                    <span className="text-secondary-700 dark:text-secondary-300">Remember me</span>
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-sm text-primary-700 hover:text-primary-800 font-medium"
                  >
                    Forgot password?
                  </Link>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn-primary w-full flex items-center justify-center gap-2 mt-8"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                      Signing in...
                    </>
                  ) : (
                    <>
                      Sign In <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </>
            )}
          </form>

          <div className="mt-6 pt-6 border-t border-gray-200 dark:border-secondary-700">
            <p className="text-center text-secondary-600 dark:text-secondary-400 text-sm">
              Staff accounts only. Contact your administrator for access.
            </p>
          </div>
        </div>

        <p className="text-center text-primary-100 text-sm mt-6">
          © 2024 TravelSaver. All rights reserved.
        </p>
      </div>
    </div>
  )
}
