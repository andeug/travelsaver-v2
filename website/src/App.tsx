import React, { Suspense } from 'react'
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Header } from './components/layout/Header'
import { Footer } from './components/layout/Footer'
import { AuthProvider } from './contexts/AuthContext'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 1000 * 60 * 5,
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
const NotFound = React.lazy(() => import('./pages/NotFound').then(m => ({ default: m.NotFound })))

function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center min-h-[60vh]">
      <div className="flex flex-col items-center gap-4">
        <div
          className="h-12 w-12 rounded-full border-4 border-t-transparent animate-spin"
          style={{ borderColor: '#0F766E', borderTopColor: 'transparent' }}
        />
        <span className="text-sm font-medium" style={{ color: '#0F766E' }}>
          Loading...
        </span>
      </div>
    </div>
  )
}

function AppRoutes() {
  return (
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/destinations" element={<DestinationsPage />} />
        <Route path="/destinations/:id" element={<DestinationDetailPage />} />
        <Route path="/booking" element={<BookingPage />} />
        <Route path="/booking/flow" element={<BookingFlowPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/wallet" element={<WalletPage />} />
        <Route path="/savings" element={<SavingsPage />} />
        <Route path="/guides" element={<GuidesPage />} />
        <Route path="/ai-planner" element={<AIPlannerPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignUpPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  )
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Router>
        <AuthProvider>
          <div className="flex flex-col min-h-screen">
            <Header />
            <main className="flex-grow">
              <AppRoutes />
            </main>
            <Footer />
          </div>
        </AuthProvider>
      </Router>
    </QueryClientProvider>
  )
}

export default App
