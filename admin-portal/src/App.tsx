import React, { Suspense, Component, ErrorInfo, ReactNode } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import AdminLayout from './components/layout/AdminLayout'
import { SuperUserProvider } from './contexts/SuperUserContext'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null; errorInfo: string }> {
  state = { error: null as Error | null, errorInfo: '' }
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack)
    this.setState({ errorInfo: info.componentStack || '' })
  }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 40, fontFamily: 'system-ui' }}>
          <h2 style={{ color: '#DC2626', marginBottom: 12 }}>Page Error</h2>
          <p style={{ color: '#374151', marginBottom: 8 }}>{this.state.error.message}</p>
          <pre style={{ fontSize: 12, color: '#6B7280', whiteSpace: 'pre-wrap', maxHeight: 200, overflow: 'auto' }}>
            {this.state.errorInfo}
          </pre>
          <button
            onClick={() => { this.setState({ error: null, errorInfo: '' }); window.location.reload() }}
            style={{ marginTop: 16, padding: '8px 16px', background: '#0F766E', color: '#fff', border: 'none', borderRadius: 8, cursor: 'pointer' }}
          >
            Reload Page
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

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
const LoginPage = React.lazy(() => import('./pages/LoginPage'))
const ForgotPasswordPage = React.lazy(() => import('./pages/ForgotPasswordPage'))
const DashboardPage = React.lazy(() => import('./pages/DashboardPage'))
const UsersListPage = React.lazy(() => import('./pages/users/UsersListPage'))
const UserDetailPage = React.lazy(() => import('./pages/users/UserDetailPage'))
const Customer360Page = React.lazy(() => import('./pages/users/Customer360Page'))
const BookingsPage = React.lazy(() => import('./pages/bookings/BookingsPage'))
const BookingDetailPage = React.lazy(() => import('./pages/bookings/BookingDetailPage'))
const SavingsOverviewPage = React.lazy(() => import('./pages/savings/SavingsOverviewPage'))
const WalletOverviewPage = React.lazy(() => import('./pages/wallet/WalletOverviewPage'))
const GuidesListPage = React.lazy(() => import('./pages/guides/GuidesListPage'))
const GuideDetailPage = React.lazy(() => import('./pages/guides/GuideDetailPage'))
const DestinationsListPage = React.lazy(() => import('./pages/destinations/DestinationsListPage'))
const DestinationEditPage = React.lazy(() => import('./pages/destinations/DestinationEditPage'))
const TicketsListPage = React.lazy(() => import('./pages/support/TicketsListPage'))
const TicketDetailPage = React.lazy(() => import('./pages/support/TicketDetailPage'))
const FAQPage = React.lazy(() => import('./pages/support/FAQPage'))
const LiveChatPage = React.lazy(() => import('./pages/support/LiveChatPage'))
const AnalyticsPage = React.lazy(() => import('./pages/analytics/AnalyticsPage'))
const AIInsightsPage = React.lazy(() => import('./pages/ai/AIInsightsPage'))
const AIConfigPage = React.lazy(() => import('./pages/ai/AIConfigPage'))
const InsurancePage = React.lazy(() => import('./pages/insurance/InsurancePage'))
const InteractionsPage = React.lazy(() => import('./pages/interactions/InteractionsPage'))
const PagesListPage = React.lazy(() => import('./pages/cms/PagesListPage'))
const MediaLibraryPage = React.lazy(() => import('./pages/cms/MediaLibraryPage'))
const ModerationPage = React.lazy(() => import('./pages/community/ModerationPage'))
const SettingsPage = React.lazy(() => import('./pages/settings/SettingsPage'))
const ReportsPage = React.lazy(() => import('./pages/reports/ReportsPage'))
const PartnersPage = React.lazy(() => import('./pages/partners/PartnersPage'))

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

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-700"></div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}

/** Route guard that additionally checks the user's role. */
function RoleProtectedRoute({ children, allowedRoles }: { children: React.ReactNode; allowedRoles: string[] }) {
  const { isAuthenticated, isLoading, user } = useAuth()

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-primary-700"></div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />
  }

  const userRole = user?.role || ''
  if (!allowedRoles.includes(userRole)) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
        <div className="text-6xl font-bold text-gray-200 dark:text-secondary-700 mb-4">403</div>
        <h1 className="text-2xl font-bold text-secondary-900 dark:text-white mb-2">Access Denied</h1>
        <p className="text-secondary-500 dark:text-gray-400 mb-6 max-w-md">
          You do not have permission to access this page. Contact your administrator if you need access.
        </p>
        <Navigate to="/dashboard" replace />
      </div>
    )
  }

  return <>{children}</>
}

function NotFoundPage() {
  const navigate = useNavigate()
  const location = useLocation()
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
      <div className="text-8xl font-bold text-gray-200 dark:text-secondary-700 mb-4">404</div>
      <h1 className="text-2xl font-bold text-secondary-900 dark:text-white mb-2">Page Not Found</h1>
      <p className="text-secondary-500 dark:text-gray-400 mb-6 max-w-md">
        The page <code className="bg-gray-100 dark:bg-secondary-700 px-2 py-0.5 rounded text-sm">{location.pathname}</code> does not exist.
      </p>
      <div className="flex gap-3">
        <button
          onClick={() => navigate('/dashboard')}
          className="px-6 py-2.5 bg-primary-700 text-white rounded-lg hover:bg-primary-800 transition-colors font-medium"
        >
          Go to Dashboard
        </button>
        <button
          onClick={() => navigate(-1)}
          className="px-6 py-2.5 border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors font-medium"
        >
          Go Back
        </button>
      </div>
    </div>
  )
}

function AppRoutes() {
  const { isAuthenticated } = useAuth()

  return (
    <ErrorBoundary>
    <Suspense fallback={<LoadingSpinner />}>
      <Routes>
        <Route
          path="/login"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <LoginPage />}
        />
        <Route
          path="/forgot-password"
          element={isAuthenticated ? <Navigate to="/dashboard" replace /> : <ForgotPasswordPage />}
        />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AdminLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />

          {/* Users — admin & super_admin only for management */}
          <Route path="users" element={<RoleProtectedRoute allowedRoles={['admin', 'super_admin', 'support_agent']}><UsersListPage /></RoleProtectedRoute>} />
          <Route path="users/:id" element={<RoleProtectedRoute allowedRoles={['admin', 'super_admin', 'support_agent']}><UserDetailPage /></RoleProtectedRoute>} />
          <Route path="users/:id/360" element={<RoleProtectedRoute allowedRoles={['super_admin']}><Customer360Page /></RoleProtectedRoute>} />

          {/* Bookings */}
          <Route path="bookings" element={<BookingsPage />} />
          <Route path="bookings/:id" element={<BookingDetailPage />} />

          {/* Savings */}
          <Route path="savings" element={<SavingsOverviewPage />} />

          {/* Wallet */}
          <Route path="wallet" element={<WalletOverviewPage />} />

          {/* Guides */}
          <Route path="guides" element={<GuidesListPage />} />
          <Route path="guides/:id" element={<GuideDetailPage />} />

          {/* Destinations */}
          <Route path="destinations" element={<DestinationsListPage />} />
          <Route path="destinations/:id" element={<DestinationEditPage />} />

          {/* Support */}
          <Route path="support/tickets" element={<TicketsListPage />} />
          <Route path="support/tickets/:id" element={<TicketDetailPage />} />
          <Route path="support/faq" element={<FAQPage />} />
          <Route path="support/chat" element={<LiveChatPage />} />

          {/* Analytics */}
          <Route path="analytics" element={<AnalyticsPage />} />

          {/* AI */}
          <Route path="ai/insights" element={<AIInsightsPage />} />
          <Route path="ai/config" element={<RoleProtectedRoute allowedRoles={['admin', 'super_admin']}><AIConfigPage /></RoleProtectedRoute>} />

          {/* Insurance */}
          <Route path="insurance" element={<InsurancePage />} />

          {/* Customer Interactions */}
          <Route path="interactions" element={<InteractionsPage />} />

          {/* CMS */}
          <Route path="cms/pages" element={<PagesListPage />} />
          <Route path="cms/media" element={<MediaLibraryPage />} />

          {/* Community */}
          <Route path="community" element={<ModerationPage />} />

          {/* Reports */}
          <Route path="reports" element={<ReportsPage />} />
          <Route path="partners" element={<RoleProtectedRoute allowedRoles={['admin', 'super_admin', 'finance_manager']}><PartnersPage /></RoleProtectedRoute>} />

          {/* Settings — admin only for system settings, all staff for profile */}
          <Route path="settings" element={<SettingsPage />} />
          {/* Partners — admin & finance only */}
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <SuperUserProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </SuperUserProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
