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

// Pages
import { HomePage } from './pages/HomePage'
import { DestinationsPage } from './pages/DestinationsPage'
import { DestinationDetailPage } from './pages/DestinationDetailPage'
import { BookingPage } from './pages/BookingPage'
import { WalletPage } from './pages/WalletPage'
import { SavingsPage } from './pages/SavingsPage'
import { GuidesPage } from './pages/GuidesPage'
import { AIPlannerPage } from './pages/AIPlannerPage'
import { LoginPage } from './pages/LoginPage'
import { SignUpPage } from './pages/SignUpPage'
import { ProfilePage } from './pages/ProfilePage'
import { HowItWorksPage } from './pages/HowItWorksPage'
import { AboutPage } from './pages/AboutPage'
import { ContactPage } from './pages/ContactPage'
import { NotFound } from './pages/NotFound'
import { BookingFlowPage } from './pages/BookingFlowPage'
import { NotificationsPage } from './pages/NotificationsPage'

function AppRoutes() {
  return (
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
