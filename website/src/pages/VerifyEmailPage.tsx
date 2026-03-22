import { useEffect, useState, useCallback, useRef } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CheckCircle, XCircle, Loader2, Mail, RefreshCw } from 'lucide-react'
import { authApi } from '../services/api'

const VERIFY_TIMEOUT_MS = 30_000 // 30 seconds

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [status, setStatus] = useState<'loading' | 'success' | 'error' | 'timeout' | 'no-token'>('loading')
  const [message, setMessage] = useState('')
  const [retryCount, setRetryCount] = useState(0)
  const abortRef = useRef<AbortController | null>(null)
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const verify = useCallback(() => {
    if (!token) {
      setStatus('no-token')
      setMessage('No verification token provided.')
      return
    }

    // Clean up any previous attempt
    if (abortRef.current) abortRef.current.abort()
    if (timeoutRef.current) clearTimeout(timeoutRef.current)

    setStatus('loading')
    setMessage('')

    const controller = new AbortController()
    abortRef.current = controller

    // Set a timeout so the page doesn't stay on loading forever
    timeoutRef.current = setTimeout(() => {
      if (controller.signal.aborted) return
      controller.abort()
      setStatus('timeout')
      setMessage('The verification request timed out. The server may be temporarily unavailable.')
    }, VERIFY_TIMEOUT_MS)

    authApi.verifyEmail(token)
      .then((res) => {
        if (controller.signal.aborted) return
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        setStatus('success')
        setMessage(res.data?.message || 'Your email has been verified successfully! You can now log in.')
      })
      .catch((err) => {
        if (controller.signal.aborted) return
        if (timeoutRef.current) clearTimeout(timeoutRef.current)
        setStatus('error')

        const statusCode = err.response?.status
        const serverMessage = err.response?.data?.detail

        if (serverMessage) {
          setMessage(serverMessage)
        } else if (!err.response) {
          // Network error — no response at all
          setMessage('Unable to reach the server. Please check your internet connection and try again.')
        } else if (statusCode === 400) {
          setMessage('This verification link is invalid. Please request a new one from the login page.')
        } else if (statusCode === 410) {
          setMessage('This verification link has expired. Please request a new verification email.')
        } else if (statusCode && statusCode >= 500) {
          setMessage('Our server encountered an error. Please try again in a few moments.')
        } else {
          setMessage('Verification failed. The link may be invalid or expired.')
        }
      })
  }, [token])

  useEffect(() => {
    verify()
    return () => {
      if (abortRef.current) abortRef.current.abort()
      if (timeoutRef.current) clearTimeout(timeoutRef.current)
    }
  }, [verify])

  const handleRetry = () => {
    setRetryCount((c) => c + 1)
    verify()
  }



  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 flex items-center justify-center px-4 py-16 transition-colors">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="max-w-md w-full text-center"
      >
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-lg p-8 border border-gray-200 dark:border-gray-700">
          {status === 'loading' && (
            <>
              <Loader2 className="w-16 h-16 text-teal-600 animate-spin mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                Verifying your email...
              </h2>
              <p className="text-gray-600 dark:text-gray-400">
                {retryCount > 0 ? `Retrying... (attempt ${retryCount + 1})` : 'Please wait a moment.'}
              </p>
            </>
          )}

          {status === 'success' && (
            <>
              <CheckCircle className="w-16 h-16 text-green-500 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                Email Verified!
              </h2>
              <p className="text-gray-600 dark:text-gray-400 mb-6">{message}</p>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-medium transition-colors"
              >
                Continue to Login
              </Link>
            </>
          )}

          {status === 'error' && (
            <>
              <XCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                Verification Failed
              </h2>
              <p className="text-gray-600 dark:text-gray-400 mb-6">{message}</p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-medium transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  Try Again
                </button>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 px-6 py-3 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-xl font-medium transition-colors"
                >
                  Go to Login
                </Link>
              </div>
            </>
          )}

          {status === 'timeout' && (
            <>
              <XCircle className="w-16 h-16 text-amber-500 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                Request Timed Out
              </h2>
              <p className="text-gray-600 dark:text-gray-400 mb-6">{message}</p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={handleRetry}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-medium transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  Retry
                </button>
                <Link
                  to="/"
                  className="inline-flex items-center gap-2 px-6 py-3 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-xl font-medium transition-colors"
                >
                  Go Home
                </Link>
              </div>
            </>
          )}

          {status === 'no-token' && (
            <>
              <Mail className="w-16 h-16 text-amber-500 mx-auto mb-4" />
              <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-2">
                No Token Provided
              </h2>
              <p className="text-gray-600 dark:text-gray-400 mb-6">
                Please use the verification link sent to your email.
              </p>
              <Link
                to="/"
                className="inline-flex items-center gap-2 px-6 py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-medium transition-colors"
              >
                Go Home
              </Link>
            </>
          )}
        </div>
      </motion.div>
    </div>
  )
}
