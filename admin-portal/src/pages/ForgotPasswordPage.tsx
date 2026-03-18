import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { MapPin, ArrowLeft } from 'lucide-react'
import { authApi } from '../services/api'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [isSubmitted, setIsSubmitted] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    try {
      await authApi.forgotPassword(email)
    } catch {
      // Silently succeed even if API fails - don't reveal whether email exists
    }

    setIsSubmitted(true)
    setIsLoading(false)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-700 to-primary-900 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center gap-2 mb-4">
            <div className="p-3 bg-white rounded-lg">
              <MapPin className="text-primary-700" size={32} />
            </div>
          </div>
          <h1 className="text-4xl font-bold text-white mb-2">TravelSaver</h1>
          <p className="text-primary-100">Staff Admin Portal</p>
        </div>

        {/* Reset Card */}
        <div className="bg-white dark:bg-secondary-800 rounded-xl shadow-2xl p-8">
          {!isSubmitted ? (
            <>
              <h2 className="text-2xl font-bold text-secondary-900 dark:text-white mb-2">Reset Password</h2>
              <p className="text-secondary-600 dark:text-secondary-400 mb-8">
                Enter your email address and we'll send you a link to reset your password.
              </p>

              <form onSubmit={handleSubmit} className="space-y-5">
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

                <button
                  type="submit"
                  disabled={isLoading}
                  className="btn-primary w-full flex items-center justify-center gap-2 mt-8"
                >
                  {isLoading ? 'Sending...' : 'Send Reset Link'}
                </button>
              </form>

              <Link
                to="/login"
                className="flex items-center justify-center gap-2 text-primary-700 hover:text-primary-800 font-medium mt-6"
              >
                <ArrowLeft size={18} />
                Back to Login
              </Link>
            </>
          ) : (
            <>
              <div className="text-center">
                <div className="w-16 h-16 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-8 h-8 text-green-600 dark:text-green-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M5 13l4 4L19 7"
                    />
                  </svg>
                </div>

                <h2 className="text-2xl font-bold text-secondary-900 dark:text-white mb-2">Check Your Email</h2>
                <p className="text-secondary-600 dark:text-gray-400 mb-4">
                  We've sent a password reset link to <strong>{email}</strong>
                </p>
                <p className="text-secondary-500 dark:text-gray-400 text-sm mb-8">
                  The link will expire in 24 hours. If you don't see the email, check your spam
                  folder.
                </p>

                <Link
                  to="/login"
                  className="btn-primary w-full inline-flex items-center justify-center gap-2"
                >
                  Back to Login
                </Link>
              </div>
            </>
          )}
        </div>

        <p className="text-center text-primary-100 text-sm mt-6">
          © 2024 TravelSaver. All rights reserved.
        </p>
      </div>
    </div>
  )
}
