import { useState, useCallback, useEffect, useRef } from 'react'
import { Loader2 } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'

// ── Type declarations for Google & Apple SDKs ──────────────────────────

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: { credential: string }) => void
            auto_select?: boolean
            cancel_on_tap_outside?: boolean
          }) => void
          prompt: (notification?: (n: { isNotDisplayed: () => boolean }) => void) => void
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>
          ) => void
        }
      }
    }
    AppleID?: {
      auth: {
        init: (config: {
          clientId: string
          scope: string
          redirectURI: string
          usePopup: boolean
        }) => void
        signIn: () => Promise<{
          authorization: {
            id_token: string
            code: string
          }
          user?: {
            name?: { firstName?: string; lastName?: string }
            email?: string
          }
        }>
      }
    }
  }
}

// ── Constants ──────────────────────────────────────────────────────────

const _env = (import.meta as any).env || {}
const GOOGLE_CLIENT_ID: string = _env.VITE_GOOGLE_CLIENT_ID ?? ''
const APPLE_CLIENT_ID: string = _env.VITE_APPLE_CLIENT_ID ?? ''
const GOOGLE_GSI_SRC = 'https://accounts.google.com/gsi/client'
const APPLE_JS_SRC =
  'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js'

const isGoogleConfigured = Boolean(GOOGLE_CLIENT_ID)
const isAppleConfigured = Boolean(APPLE_CLIENT_ID)

// ── Script loader (idempotent) ─────────────────────────────────────────

function loadScript(src: string, id: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.getElementById(id)) {
      resolve()
      return
    }
    const script = document.createElement('script')
    script.id = id
    script.src = src
    script.async = true
    script.defer = true
    script.onload = () => resolve()
    script.onerror = () => reject(new Error(`Failed to load ${src}`))
    document.head.appendChild(script)
  })
}

// ── Props ──────────────────────────────────────────────────────────────

interface SocialAuthButtonsProps {
  /** Verb shown on buttons, e.g. "Sign in" or "Sign up" */
  mode: 'login' | 'signup'
  onError: (message: string) => void
  onSuccess: () => void
}

// ── Component ──────────────────────────────────────────────────────────

export function SocialAuthButtons({ mode, onError, onSuccess }: SocialAuthButtonsProps) {
  const { socialLogin } = useAuth()
  const [googleLoading, setGoogleLoading] = useState(false)
  const [appleLoading, setAppleLoading] = useState(false)
  const googleInitializedRef = useRef(false)
  const mountedRef = useRef(true)

  const verb = mode === 'login' ? 'Sign in' : 'Sign up'

  // ── Google callback (stable ref so SDK init only happens once) ────

  const handleGoogleCredential = useCallback(
    async (response: { credential: string }) => {
      if (!mountedRef.current) return
      setGoogleLoading(true)
      try {
        await socialLogin('google', response.credential)
        if (mountedRef.current) onSuccess()
      } catch (err: unknown) {
        if (mountedRef.current) {
          const msg = err instanceof Error ? err.message : 'Google sign-in failed'
          onError(msg)
        }
      } finally {
        if (mountedRef.current) setGoogleLoading(false)
      }
    },
    [socialLogin, onError, onSuccess]
  )

  // ── Load Google GSI & initialise ──────────────────────────────────

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  useEffect(() => {
    if (googleInitializedRef.current) return
    let cancelled = false

    loadScript(GOOGLE_GSI_SRC, 'google-gsi')
      .then(() => {
        if (cancelled || !window.google) return
        window.google.accounts.id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: handleGoogleCredential,
          auto_select: false,
          cancel_on_tap_outside: true,
        })
        googleInitializedRef.current = true
      })
      .catch(() => {
        // Silently fail — the button will show an error on click instead
      })

    return () => {
      cancelled = true
    }
  }, [handleGoogleCredential])

  // ── Google button click ───────────────────────────────────────────

  const handleGoogleClick = useCallback(() => {
    if (googleLoading || appleLoading) return

    if (!window.google) {
      onError('Google sign-in is not available. Please try again later.')
      return
    }

    setGoogleLoading(true)

    window.google.accounts.id.prompt((notification) => {
      if (notification.isNotDisplayed()) {
        // One Tap not shown — fall back to an error message
        if (mountedRef.current) {
          setGoogleLoading(false)
          onError(
            'Google sign-in popup was blocked. Please allow popups or try again.'
          )
        }
      }
    })

    // Safety timeout — if nothing happens within 60 s, reset
    setTimeout(() => {
      if (mountedRef.current) setGoogleLoading(false)
    }, 60_000)
  }, [googleLoading, appleLoading, onError])

  // ── Apple button click ────────────────────────────────────────────

  const handleAppleClick = useCallback(async () => {
    if (googleLoading || appleLoading) return
    setAppleLoading(true)

    try {
      await loadScript(APPLE_JS_SRC, 'apple-auth')

      if (!window.AppleID) {
        onError('Apple sign-in is not available. Please try again later.')
        return
      }

      window.AppleID.auth.init({
        clientId: APPLE_CLIENT_ID,
        scope: 'name email',
        redirectURI: window.location.origin + '/auth/apple/callback',
        usePopup: true,
      })

      const response = await window.AppleID.auth.signIn()
      const idToken = response.authorization.id_token
      const name =
        response.user?.name
          ? `${response.user.name.firstName ?? ''} ${response.user.name.lastName ?? ''}`.trim()
          : undefined
      const email = response.user?.email ?? undefined

      await socialLogin('apple', idToken, name, email)
      if (mountedRef.current) onSuccess()
    } catch (err: unknown) {
      if (mountedRef.current) {
        // Apple throws a generic error object when user closes popup
        const msg =
          err instanceof Error
            ? err.message
            : typeof err === 'object' && err !== null && 'error' in err
              ? String((err as Record<string, unknown>).error)
              : 'Apple sign-in failed'

        // Don't show error when user simply closed the popup
        if (msg !== 'popup_closed_by_user') {
          onError(msg)
        }
      }
    } finally {
      if (mountedRef.current) setAppleLoading(false)
    }
  }, [googleLoading, appleLoading, socialLogin, onError, onSuccess])

  // ── Render ────────────────────────────────────────────────────────

  const googleDisabled = !isGoogleConfigured || googleLoading || appleLoading
  const appleDisabled = !isAppleConfigured || googleLoading || appleLoading

  return (
    <div className="grid grid-cols-2 gap-4">
      {/* Google Button */}
      <div className="relative group">
        <button
          type="button"
          disabled={googleDisabled}
          onClick={handleGoogleClick}
          className="w-full flex items-center justify-center gap-2.5 rounded-xl border-2 border-gray-200 bg-white px-4 py-3.5 font-semibold text-gray-700 transition-all hover:border-gray-300 hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:border-gray-600 dark:hover:bg-gray-750"
        >
          {googleLoading ? (
            <Loader2 className="h-5 w-5 animate-spin text-gray-500" />
          ) : (
            <svg className="h-5 w-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
          )}
          <span className="text-sm">{verb} with Google</span>
        </button>
        {!isGoogleConfigured && (
          <div className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-3 py-1.5 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 dark:bg-gray-700">
            Google sign-in is not configured
          </div>
        )}
      </div>

      {/* Apple Button */}
      <div className="relative group">
        <button
          type="button"
          disabled={appleDisabled}
          onClick={handleAppleClick}
          className="w-full flex items-center justify-center gap-2.5 rounded-xl border-2 border-gray-900 bg-gray-900 px-4 py-3.5 font-semibold text-white transition-all hover:bg-black hover:shadow-md active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 dark:border-white dark:bg-white dark:text-gray-900 dark:hover:bg-gray-100"
        >
          {appleLoading ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z" />
            </svg>
          )}
          <span className="text-sm">{verb} with Apple</span>
        </button>
        {!isAppleConfigured && (
          <div className="pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-gray-900 px-3 py-1.5 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100 dark:bg-gray-700">
            Apple sign-in is not configured
          </div>
        )}
      </div>
    </div>
  )
}
