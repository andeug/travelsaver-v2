import React, { Suspense } from 'react'
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { Header } from './components/layout/Header'
import { Footer } from './components/layout/Footer'
import { AuthProvider } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { CookieConsent } from './components/shared/CookieConsent'
import { ToastProvider } from './components/shared/Toast'
import { PageLoader } from './components/shared/PageLoader'
import { ScrollToTop } from './components/shared/ScrollToTop'
import { ErrorBoundary } from './components/shared/ErrorBoundary'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 1000 * 60 * 5,
    },
    mutations: {
      onError: (error: any) => {
        const message = error?.response?.data?.detail || error?.message || 'Something went wrong'
        // Show a toast/alert for any unhandled mutation errors
        console.error('[Mutation Error]', message)
        // Use the toast if available, otherwise alert
        try {
          const event = new CustomEvent('toast', { detail: { type: 'error', message } })
          window.dispatchEvent(event)
        } catch {
          // Fallback — at least log it
        }
      },
    },
  },
})

// Lazy-loaded pages
const HomePage = React.lazy(() => import('./pages/HomePage').then(m => ({ default: m.HomePage })))
const DestinationsPage = React.lazy(() => import('./pages/DestinationsPage').then(m => ({ default: m.DestinationsPage })))
const DestinationDetailPage = React.lazy(() => import('./pages/DestinationDetailPage').then(m => ({ default: m.DestinationDetailPage })))
const BookingPage = React.lazy(() => import('./pages/BookingPage').then(m => ({ default: m.BookingPage })))
const BookingFlowPage = React.lazy(() => import('./pages/BookingFlowPage').then(m => ({ default: m.BookingFlowPage })))
const NotificationsPage = React.lazy(() => import('./pages/NotificationsPage').then(m => ({ default: m.NotificationsPage })))
const WalletPage = React.lazy(() => import('./pages/WalletPage').then(m => ({ default: m.WalletPage })))
const SavingsPage = React.lazy(() => import('./pages/SavingsPage').then(m => ({ default: m.SavingsPage })))
const GuidesPage = React.lazy(() => import('./pages/GuidesPage').then(m => ({ default: m.GuidesPage })))
const AIPlannerPage = React.lazy(() => import('./pages/AIPlannerPage').then(m => ({ default: m.AIPlannerPage })))
const LoginPage = React.lazy(() => import('./pages/LoginPage').then(m => ({ default: m.LoginPage })))
const SignUpPage = React.lazy(() => import('./pages/SignUpPage').then(m => ({ default: m.SignUpPage })))
const ProfilePage = React.lazy(() => import('./pages/ProfilePage').then(m => ({ default: m.ProfilePage })))
const HowItWorksPage = React.lazy(() => import('./pages/HowItWorksPage').then(m => ({ default: m.HowItWorksPage })))
const AboutPage = React.lazy(() => import('./pages/AboutPage').then(m => ({ default: m.AboutPage })))
const ContactPage = React.lazy(() => import('./pages/ContactPage').then(m => ({ default: m.ContactPage })))
const CommunityPage = React.lazy(() => import('./pages/CommunityPage').then(m => ({ default: m.CommunityPage })))
const MyTripsPage = React.lazy(() => import('./pages/MyTripsPage').then(m => ({ default: m.MyTripsPage })))
const ReferralPage = React.lazy(() => import('./pages/ReferralPage').then(m => ({ default: m.ReferralPage })))
const WishlistPage = React.lazy(() => import('./pages/WishlistPage').then(m => ({ default: m.WishlistPage })))
const ComparePage = React.lazy(() => import('./pages/ComparePage').then(m => ({ default: m.ComparePage })))
const DealsPage = React.lazy(() => import('./pages/DealsPage').then(m => ({ default: m.DealsPage })))
const MyTicketsPage = React.lazy(() => import('./pages/MyTicketsPage').then(m => ({ default: m.MyTicketsPage })))
const VerifyEmailPage = React.lazy(() => import('./pages/VerifyEmailPage').then(m => ({ default: m.VerifyEmailPage })))
const LegalPage = React.lazy(() => import('./pages/LegalPage').then(m => ({ default: m.LegalPage })))
const ResetPasswordPage = React.lazy(() => import('./pages/ResetPasswordPage').then(m => ({ default: m.ResetPasswordPage })))
const NotFound = React.lazy(() => import('./pages/NotFound').then(m => ({ default: m.NotFound })))

function LoadingSpinner() {
  return <PageLoader />
}

const pageVariants = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
}

const pageTransition = {
  duration: 0.2,
  ease: 'easeInOut',
}

function AnimatedPage({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={pageTransition}
    >
      {children}
    </motion.div>
  )
}

function AppRoutes() {
  const location = useLocation()

  return (
    <AnimatePresence mode="wait">
      <Suspense fallback={<LoadingSpinner />} key={location.pathname}>
        <Routes location={location}>
          <Route path="/" element={<AnimatedPage><HomePage /></AnimatedPage>} />
          <Route path="/destinations" element={<AnimatedPage><DestinationsPage /></AnimatedPage>} />
          <Route path="/destinations/:id" element={<AnimatedPage><DestinationDetailPage /></AnimatedPage>} />
          <Route path="/booking" element={<ProtectedRoute><AnimatedPage><BookingPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/booking/flow" element={<ProtectedRoute><AnimatedPage><BookingFlowPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/notifications" element={<ProtectedRoute><AnimatedPage><NotificationsPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/wallet" element={<ProtectedRoute><AnimatedPage><WalletPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/my-trips" element={<ProtectedRoute><AnimatedPage><MyTripsPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/savings" element={<ProtectedRoute><AnimatedPage><SavingsPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/guides" element={<AnimatedPage><GuidesPage /></AnimatedPage>} />
          <Route path="/ai-planner" element={<AnimatedPage><AIPlannerPage /></AnimatedPage>} />
          <Route path="/login" element={<AnimatedPage><LoginPage /></AnimatedPage>} />
          <Route path="/signup" element={<AnimatedPage><SignUpPage /></AnimatedPage>} />
          <Route path="/profile" element={<ProtectedRoute><AnimatedPage><ProfilePage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/referral" element={<ProtectedRoute><AnimatedPage><ReferralPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/wishlist" element={<ProtectedRoute><AnimatedPage><WishlistPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/how-it-works" element={<AnimatedPage><HowItWorksPage /></AnimatedPage>} />
          <Route path="/about" element={<AnimatedPage><AboutPage /></AnimatedPage>} />
          <Route path="/community" element={<AnimatedPage><CommunityPage /></AnimatedPage>} />
          <Route path="/contact" element={<AnimatedPage><ContactPage /></AnimatedPage>} />
          <Route path="/compare" element={<AnimatedPage><ComparePage /></AnimatedPage>} />
          <Route path="/deals" element={<AnimatedPage><DealsPage /></AnimatedPage>} />
          <Route path="/my-tickets" element={<ProtectedRoute><AnimatedPage><MyTicketsPage /></AnimatedPage></ProtectedRoute>} />
          <Route path="/verify-email" element={<AnimatedPage><VerifyEmailPage /></AnimatedPage>} />
          <Route path="/reset-password" element={<AnimatedPage><ResetPasswordPage /></AnimatedPage>} />
          <Route path="/legal/:slug" element={<AnimatedPage><LegalPage /></AnimatedPage>} />
          <Route path="*" element={<AnimatedPage><NotFound /></AnimatedPage>} />
        </Routes>
      </Suspense>
    </AnimatePresence>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <ThemeProvider>
          <AuthProvider>
            <ToastProvider>
              <div className="flex flex-col min-h-screen bg-slate-50 dark:bg-gray-900 text-slate-800 dark:text-gray-100 transition-colors duration-200">
                <Header />
                <main className="flex-grow">
                  <ErrorBoundary>
                    <AppRoutes />
                  </ErrorBoundary>
                </main>
                <Footer />
                <ScrollToTop />
                <CookieConsent />
                {/* Floating Support Button */}
                <a
                  href="/my-tickets"
                  className="fixed bottom-6 right-6 z-50 w-14 h-14 bg-teal-600 hover:bg-teal-700 text-white rounded-full shadow-lg flex items-center justify-center transition-all hover:scale-110 group"
                  title="Support"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white"></span>
                </a>
              </div>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </Router>
    </QueryClientProvider>
  )
}

export default App
