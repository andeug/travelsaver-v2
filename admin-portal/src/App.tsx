import React from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import AdminLayout from './components/layout/AdminLayout'
import LoginPage from './pages/LoginPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import DashboardPage from './pages/DashboardPage'
import UsersListPage from './pages/users/UsersListPage'
import UserDetailPage from './pages/users/UserDetailPage'
import BookingsPage from './pages/bookings/BookingsPage'
import BookingDetailPage from './pages/bookings/BookingDetailPage'
import SavingsOverviewPage from './pages/savings/SavingsOverviewPage'
import WalletOverviewPage from './pages/wallet/WalletOverviewPage'
import GuidesListPage from './pages/guides/GuidesListPage'
import GuideDetailPage from './pages/guides/GuideDetailPage'
import DestinationsListPage from './pages/destinations/DestinationsListPage'
import DestinationEditPage from './pages/destinations/DestinationEditPage'
import TicketsListPage from './pages/support/TicketsListPage'
import TicketDetailPage from './pages/support/TicketDetailPage'
import FAQPage from './pages/support/FAQPage'
import LiveChatPage from './pages/support/LiveChatPage'
import AnalyticsPage from './pages/analytics/AnalyticsPage'
import AIInsightsPage from './pages/ai/AIInsightsPage'
import AIConfigPage from './pages/ai/AIConfigPage'
import PagesListPage from './pages/cms/PagesListPage'
import MediaLibraryPage from './pages/cms/MediaLibraryPage'
import ModerationPage from './pages/community/ModerationPage'
import SettingsPage from './pages/settings/SettingsPage'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
      staleTime: 1000 * 60 * 5,
    },
  },
})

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

function AppRoutes() {
  const { isAuthenticated } = useAuth()

  return (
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

        {/* Users */}
        <Route path="users" element={<UsersListPage />} />
        <Route path="users/:id" element={<UserDetailPage />} />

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
        <Route path="ai/config" element={<AIConfigPage />} />

        {/* CMS */}
        <Route path="cms/pages" element={<PagesListPage />} />
        <Route path="cms/media" element={<MediaLibraryPage />} />

        {/* Community */}
        <Route path="community" element={<ModerationPage />} />

        {/* Settings */}
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
