import React, { useState, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Mail, Lock, LogIn, AlertCircle, Loader2, CheckCircle, Shield } from 'lucide-react'
import { useAuth, TwoFactorRequiredError } from '../contexts/AuthContext'
import { authApi } from '../services/api'
import { SocialAuthButtons } from '../components/auth/SocialAuthButtons'
import { SEOHead } from '../components/shared/SEOHead'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [forgotPasswordMode, setForgotPasswordMode] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotSent, setForgotSent] = useState(false)
  const [forgotLoading, setForgotLoading] = useState(false)
  // 2FA state
  const [twoFactorMode, setTwoFactorMode] = useState(false)
  const [tempToken, setTempToken] = useState('')
  const [totpCode, setTotpCode] = useState('')
  const [verifying2FA, setVerifying2FA] = useState(false)
  const [backupCodeMode, setBackupCodeMode] = useState(false)
  const [backupCode, setBackupCode] = useState('')
  const { login, verify2FA, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as any)?.from?.pathname || '/'

  // Redirect if already authenticated
  useEffect(() => {
    if (isAuthenticated) {
      navigate(from, { replace: true })
    }
  }, [isAuthenticated, navigate, from])

  const validateEmail = (val: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!validateEmail(email)) {
      setError('Please enter a valid email address')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    setLoading(true)
    try {
      await login(email, password)
      if (rememberMe) {
        localStorage.setItem('remember_email', email)
      } else {
        localStorage.removeItem('remember_email')
      }
      navigate(from, { replace: true })
    } catch (err: unknown) {
      if (err instanceof TwoFactorRequiredError) {
        setTempToken(err.tempToken)
        setTwoFactorMode(true)
        setError('')
      } else {
        const message = err instanceof Error ? err.message : 'Login failed'
        setError(message)
      }
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validateEmail(forgotEmail)) {
      setError('Please enter a valid email address')
      return
    }
    setForgotLoading(true)
    setError('')
    try {
      await authApi.forgotPassword(forgotEmail)
      setForgotSent(true)
    } catch {
      // Show success regardless for security
      setForgotSent(true)
    } finally {
      setForgotLoading(false)
    }
  }

  const handle2FASubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (totpCode.length !== 6) {
      setError('Please enter a 6-digit code')
      return
    }
    setVerifying2FA(true)
    setError('')
    try {
      await verify2FA(tempToken, totpCode)
      if (rememberMe) {
        localStorage.setItem('remember_email', email)
      }
      navigate(from, { replace: true })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Verification failed'
      setError(message)
      setTotpCode('')
    } finally {
      setVerifying2FA(false)
    }
  }

  const handleBackupCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!backupCode.trim()) {
      setError('Please enter a backup code')
      return
    }
    setVerifying2FA(true)
    setError('')
    try {
      const response = await authApi.recoverWith2FABackup(tempToken, backupCode.trim())
      const { access_token, refresh_token } = response.data
      localStorage.setItem('authToken', access_token)
      localStorage.setItem('refresh_token', refresh_token)
      if (rememberMe) {
        localStorage.setItem('remember_email', email)
      }
      navigate(from, { replace: true })
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : (err as any)?.response?.data?.detail || 'Invalid backup code'
      setError(message)
      setBackupCode('')
    } finally {
      setVerifying2FA(false)
    }
  }

  // Restore remembered email
  useEffect(() => {
    const saved = localStorage.getItem('remember_email')
    if (saved) {
      setEmail(saved)
      setRememberMe(true)
    }
  }, [])

  // Animated background particles
  const particles = Array.from({ length: 20 }, (_, i) => ({
    id: i,
    x: Math.random() * 100,
    y: Math.random() * 100,
    size: Math.random() * 4 + 2,
    duration: Math.random() * 10 + 10,
    delay: Math.random() * 5,
  }))

  if (isAuthenticated) return null

  return (
    <div className="min-h-screen grid md:grid-cols-2 gap-0">
    <SEOHead title="Login | TravelSaver" description="Sign in to your TravelSaver account to manage savings, bookings, and travel plans." />
      {/* Left Side - Branding with animated background */}
      <motion.div
        initial={{ opacity: 0, x: -20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6 }}
        className="hidden md:flex flex-col justify-center items-center bg-gradient-brand p-12 relative overflow-hidden"
      >
        {/* Animated particles */}
        {particles.map((p) => (
          <motion.div
            key={p.id}
            className="absolute rounded-full bg-white/10"
            style={{ width: p.size, height: p.size, left: `${p.x}%`, top: `${p.y}%` }}
            animate={{
              y: [-20, 20, -20],
              x: [-10, 10, -10],
              opacity: [0.2, 0.5, 0.2],
            }}
            transition={{
              duration: p.duration,
              repeat: Infinity,
              delay: p.delay,
              ease: 'easeInOut',
            }}
          />
        ))}

        <div className="max-w-md text-white relative z-10">
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            className="w-16 h-16 bg-white/20 rounded-2xl flex items-center justify-center mb-8 backdrop-blur-sm"
          >
            <div className="w-10 h-10 bg-white rounded-lg" />
          </motion.div>

          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="text-5xl font-bold mb-6"
          >
            Welcome Back!
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.4 }}
            className="text-xl text-teal-50 mb-8"
          >
            Continue your journey towards your dream destinations with TravelSaver.
          </motion.p>

          <div className="space-y-4">
            {[
              'Access your savings goals anytime',
              'Manage your bookings and wallet',
              'Get exclusive travel deals and rewards',
            ].map((text, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.4, delay: 0.5 + i * 0.1 }}
                className="flex items-start gap-4"
              >
                <div className="w-6 h-6 rounded-full bg-white/30 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <CheckCircle className="w-4 h-4" />
                </div>
                <p className="text-teal-50">{text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Right Side - Form */}
      <motion.div
        initial={{ opacity: 0, x: 20 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.6 }}
        className="flex flex-col justify-center items-center p-6 md:p-12 bg-white dark:bg-gray-900"
      >
        <div className="w-full max-w-md">
          {twoFactorMode ? (
            /* 2FA Verification Form */
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
              className="text-center"
            >
              <div className="w-16 h-16 rounded-full bg-teal-100 dark:bg-teal-900/30 flex items-center justify-center mx-auto mb-6">
                <Shield className="w-8 h-8 text-teal-600 dark:text-teal-400" />
              </div>
              <h2 className="text-3xl font-bold mb-2 dark:text-white">Two-Factor Authentication</h2>
              <p className="text-gray-600 dark:text-gray-400 mb-8">
                Enter the 6-digit code from your authenticator app
              </p>

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm flex items-center gap-2"
                >
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  {error}
                </motion.div>
              )}

              <form onSubmit={handle2FASubmit} className="space-y-6">
                <div>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={totpCode}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 6)
                      setTotpCode(val)
                      setError('')
                    }}
                    placeholder="000000"
                    className="input-field text-center text-2xl tracking-[0.5em] font-mono"
                    autoFocus
                  />
                </div>

                <button
                  type="submit"
                  disabled={verifying2FA || totpCode.length !== 6}
                  className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {verifying2FA ? (
                    <><Loader2 className="w-5 h-5 animate-spin" /> Verifying...</>
                  ) : (
                    'Verify Code'
                  )}
                </button>
              </form>

              <div className="mt-6 flex flex-col items-center gap-3">
                {!backupCodeMode ? (
                  <button
                    type="button"
                    onClick={() => { setBackupCodeMode(true); setError(''); setTotpCode('') }}
                    className="text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 text-sm"
                  >
                    Lost access to your authenticator? Use a backup code
                  </button>
                ) : (
                  <form onSubmit={handleBackupCodeSubmit} className="w-full space-y-3">
                    <p className="text-sm text-gray-600 dark:text-gray-400 text-center">
                      Enter one of your backup codes:
                    </p>
                    <input
                      type="text"
                      value={backupCode}
                      onChange={(e) => { setBackupCode(e.target.value); setError('') }}
                      placeholder="Enter backup code"
                      className="input-field text-center font-mono"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={verifying2FA || !backupCode.trim()}
                      className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {verifying2FA ? (
                        <><Loader2 className="w-5 h-5 animate-spin" /> Verifying...</>
                      ) : (
                        'Use Backup Code'
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => { setBackupCodeMode(false); setBackupCode(''); setError('') }}
                      className="w-full text-center text-sm text-gray-500 hover:text-gray-700"
                    >
                      Use authenticator code instead
                    </button>
                  </form>
                )}
                <button
                  onClick={() => { setTwoFactorMode(false); setTotpCode(''); setTempToken(''); setError(''); setBackupCodeMode(false); setBackupCode('') }}
                  className="text-teal-600 hover:text-teal-700 font-semibold text-sm"
                >
                  &larr; Back to sign in
                </button>
              </div>
            </motion.div>
          ) : forgotPasswordMode ? (
            /* Forgot Password Form */
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <button
                onClick={() => { setForgotPasswordMode(false); setForgotSent(false); setError('') }}
                className="text-teal-600 hover:text-teal-700 font-semibold text-sm mb-6 flex items-center gap-1"
              >
                &larr; Back to sign in
              </button>

              {forgotSent ? (
                <div className="text-center py-8">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center mx-auto mb-4">
                    <CheckCircle className="w-8 h-8 text-emerald-600" />
                  </div>
                  <h2 className="text-2xl font-bold mb-2 dark:text-white">Check Your Email</h2>
                  <p className="text-gray-600 dark:text-gray-400 mb-4">
                    If an account exists for <strong>{forgotEmail}</strong>, you will receive
                    a password reset link shortly.
                  </p>
                  <button
                    onClick={() => { setForgotPasswordMode(false); setForgotSent(false) }}
                    className="text-teal-600 hover:text-teal-700 font-semibold"
                  >
                    Return to sign in
                  </button>
                </div>
              ) : (
                <>
                  <h2 className="text-3xl font-bold mb-2 dark:text-white">Reset Password</h2>
                  <p className="text-gray-600 dark:text-gray-400 mb-8">
                    Enter your email address and we will send you a link to reset your password.
                  </p>

                  {error && (
                    <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm flex items-center gap-2">
                      <AlertCircle className="w-5 h-5 flex-shrink-0" />
                      {error}
                    </div>
                  )}

                  <form onSubmit={handleForgotPassword} className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Email Address</label>
                      <div className="relative">
                        <Mail className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                        <input
                          type="email"
                          value={forgotEmail}
                          onChange={(e) => setForgotEmail(e.target.value)}
                          placeholder="name@example.com"
                          className="input-field pl-12"
                          required
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={forgotLoading}
                      className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {forgotLoading ? (
                        <><Loader2 className="w-5 h-5 animate-spin" /> Sending...</>
                      ) : (
                        'Send Reset Link'
                      )}
                    </button>
                  </form>
                </>
              )}
            </motion.div>
          ) : (
            /* Login Form */
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3 }}
            >
              <h2 className="text-3xl font-bold mb-2 dark:text-white">Sign In</h2>
              <p className="text-gray-600 dark:text-gray-400 mb-8">Enter your details to access your account</p>

              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm flex items-center gap-2"
                >
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  {error}
                </motion.div>
              )}

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Email */}
                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => { setEmail(e.target.value); setError('') }}
                      placeholder="name@example.com"
                      className="input-field pl-12"
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-3.5 w-5 h-5 text-gray-400" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => { setPassword(e.target.value); setError('') }}
                      placeholder="Enter your password"
                      className="input-field pl-12 pr-12"
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-3.5 text-gray-400 hover:text-gray-600"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                    </button>
                  </div>
                </div>

                {/* Remember Me & Forgot Password */}
                <div className="flex items-center justify-between text-sm">
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-teal-600 focus:ring-teal-500"
                    />
                    <span className="text-gray-700 dark:text-gray-300">Remember me</span>

                  </label>
                  <button
                    type="button"
                    onClick={() => { setForgotPasswordMode(true); setForgotEmail(email); setError('') }}
                    className="text-teal-600 hover:text-teal-700 font-semibold"
                  >
                    Forgot password?
                  </button>
                </div>

                {/* Sign In Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="btn-primary w-full flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? (
                    <><Loader2 className="w-5 h-5 animate-spin" /> Signing in...</>
                  ) : (
                    <><LogIn className="w-5 h-5" /> Sign In</>
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="relative my-8">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200 dark:border-gray-700" />
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-white dark:bg-gray-900 text-gray-500 dark:text-gray-400">Or continue with</span>
                </div>
              </div>

              {/* Social Login */}
              <div className="mb-8">
                <SocialAuthButtons
                  mode="login"
                  onError={(msg) => setError(msg)}
                  onSuccess={() => navigate(from, { replace: true })}
                />
              </div>

              {/* Sign Up Link */}
              <p className="text-center text-gray-600 dark:text-gray-400">
                Don&apos;t have an account?{' '}
                <Link to="/signup" className="text-teal-600 hover:text-teal-700 font-semibold">
                  Create one
                </Link>
              </p>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  )
}
