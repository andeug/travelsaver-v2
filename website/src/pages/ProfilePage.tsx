import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  User, Lock, Bell, Shield, LogOut, Edit2, Check, X, Loader2,
  Wallet, Target, Calendar, Star, Award, ChevronRight,
  CreditCard, ArrowUpRight, ArrowDownLeft, Trash2, Eye, EyeOff,
  Smartphone,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { authApi, walletApi, bookingsApi, savingsApi, rewardsApi, preferencesApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'
import { ErrorState } from '../components/shared/EmptyState'
import { SEOHead } from '../components/shared/SEOHead'

const tierColors: Record<string, string> = {
  bronze: 'bg-amber-100 text-amber-800 border-amber-300',
  silver: 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600',
  gold: 'bg-yellow-100 text-yellow-800 border-yellow-400',
  platinum: 'bg-purple-100 text-purple-800 border-purple-300',
}

const statusColors: Record<string, string> = {
  confirmed: 'bg-emerald-100 text-emerald-700',
  pending: 'bg-yellow-100 text-yellow-700',
  cancelled: 'bg-red-100 text-red-700',
  completed: 'bg-blue-100 text-blue-700',
}

export function ProfilePage() {
  const { user, logout, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const [activeTab, setActiveTab] = useState('overview')
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editForm, setEditForm] = useState({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
    email: user?.email || '',
    phone: '',
  })

  const [passwordForm, setPasswordForm] = useState({
    old_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [passwordSuccess, setPasswordSuccess] = useState(false)
  const [showOldPassword, setShowOldPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // 2FA state
  const [twoFAModalOpen, setTwoFAModalOpen] = useState(false)
  const [twoFAQrUrl, setTwoFAQrUrl] = useState<string | null>(null)
  const [twoFASecret, setTwoFASecret] = useState<string | null>(null)
  const [twoFACode, setTwoFACode] = useState('')
  const [twoFAEnabled, setTwoFAEnabled] = useState(false)
  const [twoFAError, setTwoFAError] = useState<string | null>(null)
  const [twoFABackupCodes, setTwoFABackupCodes] = useState<string[]>([])
  const [showBackupCodes, setShowBackupCodes] = useState(false)
  const [disableTwoFACode, setDisableTwoFACode] = useState('')
  const [disableTwoFAOpen, setDisableTwoFAOpen] = useState(false)

  const queryClient = useQueryClient()

  // Unified dashboard query — single request for all profile data
  const { data: dashData } = useQuery({
    queryKey: ['my-dashboard'],
    queryFn: () => authApi.dashboard(),
    enabled: isAuthenticated,
  })
  const dash = dashData?.data

  // Fallback individual queries for data the dashboard doesn't include
  const { data: walletData, isLoading: walletLoading, isError: walletError } = useQuery({
    queryKey: ['wallet-balance'],
    queryFn: () => walletApi.balance(),
    enabled: isAuthenticated && !dash,
  })

  const { data: bookingsData, isLoading: bookingsLoading, isError: bookingsError } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => bookingsApi.my(),
    enabled: isAuthenticated && !dash,
  })

  const { data: savingsData, isLoading: savingsLoading } = useQuery({
    queryKey: ['my-savings'],
    queryFn: () => savingsApi.list(),
    enabled: isAuthenticated && !dash,
  })

  const { data: rewardsData, isLoading: rewardsLoading, isError: rewardsError } = useQuery({
    queryKey: ['my-rewards'],
    queryFn: () => rewardsApi.myRewards(),
    enabled: isAuthenticated && !dash,
  })

  const { data: transactionsData, isLoading: txLoading } = useQuery({
    queryKey: ['wallet-transactions'],
    queryFn: () => walletApi.transactions({ limit: 5 }),
    enabled: isAuthenticated,
  })

  // Notification preferences
  const notificationKeys = [
    'trip_reminders',
    'savings_updates',
    'special_offers',
    'account_security',
    'wallet_activity',
    'community_updates',
  ] as const

  const [notifPrefs, setNotifPrefs] = useState<Record<string, boolean>>({
    trip_reminders: true,
    savings_updates: true,
    special_offers: true,
    account_security: true,
    wallet_activity: false,
    community_updates: false,
  })
  const [notifSaveSuccess, setNotifSaveSuccess] = useState(false)

  const { data: prefsData } = useQuery({
    queryKey: ['user-preferences'],
    queryFn: () => preferencesApi.get(),
    enabled: isAuthenticated,
  })

  useEffect(() => {
    const prefs = prefsData?.data?.notifications || prefsData?.data
    if (prefs && typeof prefs === 'object') {
      setNotifPrefs((prev) => ({
        ...prev,
        ...Object.fromEntries(
          notificationKeys.filter((k) => k in prefs).map((k) => [k, !!prefs[k]])
        ),
      }))
    }
  }, [prefsData])

  const savePreferencesMutation = useMutation({
    mutationFn: (data: Record<string, boolean>) =>
      preferencesApi.update({ notifications: data }),
    onSuccess: () => {
      setNotifSaveSuccess(true)
      queryClient.invalidateQueries({ queryKey: ['user-preferences'] })
      setTimeout(() => setNotifSaveSuccess(false), 3000)
    },
  })

  // Initialize phone from dashboard data when it loads
  useEffect(() => {
    const phone = dash?.user?.phone || dash?.profile?.phone
    if (phone) {
      setEditForm((prev) => ({ ...prev, phone }))
    }
  }, [dash])

  const profileLoading = walletLoading || bookingsLoading || savingsLoading || rewardsLoading || txLoading
  const profileError = walletError && bookingsError && rewardsError

  const changePasswordMutation = useMutation({
    mutationFn: (data: { old_password: string; new_password: string }) =>
      authApi.changePassword(data),
    onSuccess: () => {
      setPasswordSuccess(true)
      setPasswordForm({ old_password: '', new_password: '', confirm_password: '' })
      setTimeout(() => setPasswordSuccess(false), 3000)
    },
  })

  // Profile edit mutation
  const editProfileMutation = useMutation({
    mutationFn: (data: { first_name?: string; last_name?: string; email?: string; phone?: string }) =>
      authApi.updateProfile(data),
    onSuccess: async () => {
      // Refresh user data from context without full page reload
      try {
        const token = localStorage.getItem('authToken')
        if (token) {
          const response = await authApi.me()
          const data = response.data
          // Update cached auth_user in localStorage for AuthContext
          const u = {
            id: data.id,
            email: data.email,
            first_name: data.first_name,
            last_name: data.last_name,
            role: data.role,
            is_active: data.is_active,
            avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${data.email}`,
          }
          localStorage.setItem('auth_user', JSON.stringify(u))
        }
      } catch {
        // Silently continue — data will refresh on next page load
      }
      queryClient.invalidateQueries({ queryKey: ['wallet-balance'] })
      queryClient.invalidateQueries({ queryKey: ['my-dashboard'] })
      setEditModalOpen(false)
    },
    onError: (error: any) => {
      // Show error to user instead of failing silently
      setDeleteError(error?.response?.data?.detail || 'Failed to update profile. Please try again.')
    },
  })

  // 2FA setup mutation
  const setup2FAMutation = useMutation({
    mutationFn: () => authApi.setup2FA(),
    onSuccess: (response) => {
      const data = response.data
      setTwoFAQrUrl(data?.qr_code_url || data?.qr_url || data?.otpauth_url || null)
      setTwoFASecret(data?.secret || data?.manual_key || null)
      setTwoFAError(null)
    },
    onError: (error: any) => {
      setTwoFAError(error?.response?.data?.detail || 'Failed to set up 2FA. Please try again.')
    },
  })

  // 2FA verify mutation
  const verify2FAMutation = useMutation({
    mutationFn: (code: string) => authApi.verify2FA(code),
    onSuccess: (response) => {
      setTwoFAEnabled(true)
      setTwoFACode('')
      setTwoFAError(null)
      // Capture backup codes from the response
      const codes = response.data?.backup_codes || []
      if (codes.length > 0) {
        setTwoFABackupCodes(codes)
        setShowBackupCodes(true)
      }
      // Never auto-close — user must dismiss the modal manually
    },
    onError: (error: any) => {
      setTwoFAError(error?.response?.data?.detail || 'Invalid code. Please try again.')
    },
  })

  // 2FA disable mutation
  const disable2FAMutation = useMutation({
    mutationFn: (code: string) => authApi.disable2FA(code),
    onSuccess: () => {
      setTwoFAEnabled(false)
      setDisableTwoFAOpen(false)
      setDisableTwoFACode('')
      setTwoFAError(null)
    },
    onError: (error: any) => {
      setTwoFAError(error?.response?.data?.detail || 'Invalid code. Could not disable 2FA.')
    },
  })

  // Derived data
  // Use dashboard data when available, fallback to individual queries
  const wallet = dash?.wallet || walletData?.data
  const balance = wallet?.balance ?? wallet?.amount ?? 0
  const bookings = dash?.bookings?.recent || (Array.isArray(bookingsData?.data) ? bookingsData.data : bookingsData?.data?.items || [])
  const recentBookings = bookings.slice(0, 5)
  const savings = dash?.savings?.goals || (Array.isArray(savingsData?.data) ? savingsData.data : savingsData?.data?.items || [])
  const transactions = dash?.recent_transactions || (Array.isArray(transactionsData?.data) ? transactionsData.data : transactionsData?.data?.items || [])
  const rewards = dash?.rewards || rewardsData?.data
  const currentTier = rewards?.tier || rewards?.current_tier || 'Bronze'
  const currentPoints = rewards?.points_balance || rewards?.points || rewards?.total_points || 0
  const tierKey = typeof currentTier === 'string' ? currentTier.toLowerCase() : 'bronze'

  const totalSaved = savings.reduce((sum: number, s: any) => sum + (s.current_amount || s.saved || 0), 0)

  const displayName = `${user?.first_name || ''} ${user?.last_name || ''}`.trim() || 'User'

  const passwordStrengthErrors = (pw: string): string[] => {
    const errors: string[] = []
    if (pw.length < 8) errors.push('At least 8 characters')
    if (!/[A-Z]/.test(pw)) errors.push('At least one uppercase letter')
    if (!/[a-z]/.test(pw)) errors.push('At least one lowercase letter')
    if (!/\d/.test(pw)) errors.push('At least one digit')
    return errors
  }

  const pwErrors = passwordStrengthErrors(passwordForm.new_password)

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (passwordForm.new_password !== passwordForm.confirm_password) return
    if (pwErrors.length > 0) return
    changePasswordMutation.mutate({
      old_password: passwordForm.old_password,
      new_password: passwordForm.new_password,
    })
  }

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900">
      <SEOHead title="My Profile | TravelSaver" description="Manage your TravelSaver profile, settings, and rewards." />
        <div className="text-center">
          <h2 className="text-2xl font-bold mb-4">Please sign in</h2>
          <p className="text-gray-600 dark:text-gray-300 mb-6">You need to be logged in to view your profile.</p>
          <Link to="/login" className="btn-primary">Sign In</Link>
        </div>
      </div>
    )
  }

  if (profileError && !profileLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <ErrorState
            title="Couldn't load profile"
            message="We had trouble loading your profile data. Please check your connection and try again."
            onRetry={() => window.location.reload()}
          />
        </div>
      </div>
    )
  }

  if (profileLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="animate-pulse space-y-6">
            {/* Profile header skeleton */}
            <div className="bg-gray-200 dark:bg-gray-700 rounded-2xl h-64" />
            {/* Tab bar skeleton */}
            <div className="flex gap-4 border-b dark:border-gray-700 pb-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-8 w-28 bg-gray-200 dark:bg-gray-700 rounded" />
              ))}
            </div>
            {/* Content skeleton */}
            <div className="space-y-6">
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 space-y-4">
                <div className="h-6 w-40 bg-gray-200 dark:bg-gray-700 rounded" />
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900 rounded-lg">
                      <div className="space-y-2 flex-1">
                        <div className="h-4 w-48 bg-gray-200 dark:bg-gray-700 rounded" />
                        <div className="h-3 w-32 bg-gray-200 dark:bg-gray-700 rounded" />
                      </div>
                      <div className="h-6 w-20 bg-gray-200 dark:bg-gray-700 rounded" />
                    </div>
                  ))}
                </div>
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-xl p-6 space-y-4">
                <div className="h-6 w-40 bg-gray-200 dark:bg-gray-700 rounded" />
                {[1, 2, 3].map((i) => (
                  <div key={i} className="space-y-2">
                    <div className="flex justify-between">
                      <div className="h-4 w-32 bg-gray-200 dark:bg-gray-700 rounded" />
                      <div className="h-3 w-24 bg-gray-200 dark:bg-gray-700 rounded" />
                    </div>
                    <div className="h-2.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const tabs = [
    { id: 'overview', label: 'Overview', icon: User },
    { id: 'settings', label: 'Settings', icon: Lock },
    { id: 'notifications', label: 'Notifications', icon: Bell },
  ]

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <Breadcrumbs />
        {/* Profile Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="bg-gradient-brand rounded-2xl text-white p-8 mb-8"
        >
          <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
            <img
              src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.email}`}
              alt={displayName}
              className="w-20 h-20 rounded-full border-4 border-white/30"
            />
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-1">
                <h1 className="text-3xl font-bold">{displayName}</h1>
                <span className={`text-xs font-bold px-3 py-1 rounded-full border capitalize ${tierColors[tierKey] || tierColors.bronze}`}>
                  {currentTier}
                </span>
              </div>
              <p className="text-teal-100">{user?.email}</p>
              <p className="text-teal-200 text-sm mt-1">
                Member since joining TravelSaver
              </p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => setEditModalOpen(true)}
                className="flex items-center gap-2 px-4 py-2 bg-white/20 hover:bg-white/30 rounded-lg transition-colors text-sm font-semibold backdrop-blur-sm"
              >
                <Edit2 className="w-4 h-4" />
                Edit Profile
              </button>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
            {[
              { label: 'Wallet Balance', value: `KES ${balance.toLocaleString()}`, icon: Wallet },
              { label: 'Total Saved', value: `KES ${totalSaved.toLocaleString()}`, icon: Target },
              { label: 'Bookings', value: String(bookings.length), icon: Calendar },
              { label: 'Reward Points', value: rewardsLoading ? '...' : String(currentPoints), icon: Star },
            ].map((stat, i) => {
              const Icon = stat.icon
              return (
                <motion.div
                  key={stat.label}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.1 + i * 0.05 }}
                  className="bg-white/10 backdrop-blur-sm rounded-lg p-4"
                >
                  <div className="flex items-center gap-2 mb-2">
                    <Icon className="w-4 h-4 text-teal-200" />
                    <span className="text-teal-200 text-xs">{stat.label}</span>
                  </div>
                  <p className="text-xl font-bold">{stat.value}</p>
                </motion.div>
              )
            })}
          </div>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-1 border-b dark:border-gray-700 mb-8 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-3 font-semibold border-b-2 transition-colors whitespace-nowrap text-sm ${
                  activeTab === tab.id
                    ? 'border-teal-600 text-teal-600'
                    : 'border-transparent text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
                }`}
              >
                <Icon className="w-4 h-4" />
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Tab Content */}
        <motion.div
          key={activeTab}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
        >
          {/* Overview Tab */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              {/* Recent Bookings */}
              <div className="card p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-teal-600" />
                    Recent Bookings
                  </h2>
                  <Link to="/booking" className="text-teal-600 hover:text-teal-700 text-sm font-semibold flex items-center gap-1">
                    View All <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>

                {recentBookings.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                    <Calendar className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                    <p className="font-semibold mb-2">No bookings yet</p>
                    <p className="text-sm mb-4">Start exploring destinations and book your first trip!</p>
                    <Link to="/destinations" className="btn-primary text-sm">Browse Destinations</Link>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {recentBookings.map((booking: any, i: number) => (
                      <motion.div
                        key={booking.id || i}
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: i * 0.05 }}
                        className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                      >
                        <div className="flex-1">
                          <p className="font-semibold text-sm">
                            {booking.destination_name || booking.title || `Booking #${(booking.id || '').slice(0, 8)}`}
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                            {booking.check_in || booking.start_date || booking.created_at
                              ? new Date(booking.check_in || booking.start_date || booking.created_at).toLocaleDateString()
                              : 'Date TBD'}
                          </p>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-sm">
                            KES {(booking.total_amount || booking.amount || 0).toLocaleString()}
                          </span>
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                            statusColors[booking.status?.toLowerCase()] || 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                          }`}>
                            {booking.status || 'Pending'}
                          </span>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                )}
              </div>

              {/* Savings Goals */}
              <div className="card p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Target className="w-5 h-5 text-teal-600" />
                    Savings Goals
                  </h2>
                  <Link to="/savings" className="text-teal-600 hover:text-teal-700 text-sm font-semibold flex items-center gap-1">
                    Manage Goals <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>

                {savings.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                    <Target className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                    <p className="font-semibold mb-2">No savings goals yet</p>
                    <p className="text-sm mb-4">Create a goal and start saving towards your next trip!</p>
                    <Link to="/savings" className="btn-primary text-sm">Create Goal</Link>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {savings.slice(0, 4).map((goal: any, i: number) => {
                      const current = goal.current_amount || goal.saved || 0
                      const target = goal.target_amount || goal.target || 1
                      const pct = Math.min((current / target) * 100, 100)
                      return (
                        <motion.div
                          key={goal.id || i}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.05 }}
                        >
                          <div className="flex justify-between items-center mb-2">
                            <span className="font-semibold text-sm">{goal.name || goal.title || 'Savings Goal'}</span>
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                              KES {current.toLocaleString()} / {target.toLocaleString()}
                            </span>
                          </div>
                          <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2.5">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${pct}%` }}
                              transition={{ duration: 0.8, delay: i * 0.1 }}
                              className={`h-full rounded-full ${pct >= 100 ? 'bg-emerald-500' : 'bg-teal-600'}`}
                            />
                          </div>
                          <p className="text-xs text-gray-400 mt-1 text-right">{pct.toFixed(0)}% complete</p>
                        </motion.div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Recent Transactions */}
              <div className="card p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-teal-600" />
                    Recent Transactions
                  </h2>
                  <Link to="/wallet" className="text-teal-600 hover:text-teal-700 text-sm font-semibold flex items-center gap-1">
                    View All <ChevronRight className="w-4 h-4" />
                  </Link>
                </div>

                {transactions.length === 0 ? (
                  <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                    <CreditCard className="w-10 h-10 mx-auto mb-3 text-gray-300" />
                    <p className="font-semibold mb-2">No transactions yet</p>
                    <p className="text-sm">Top up your wallet to get started.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {transactions.map((tx: any, i: number) => {
                      const isCredit = tx.type === 'credit' || tx.type === 'top_up' || tx.type === 'deposit' || (tx.amount > 0 && tx.type !== 'debit')
                      return (
                        <div
                          key={tx.id || i}
                          className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-lg"
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                              isCredit ? 'bg-emerald-100' : 'bg-red-100'
                            }`}>
                              {isCredit ? (
                                <ArrowDownLeft className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <ArrowUpRight className="w-4 h-4 text-red-600" />
                              )}
                            </div>
                            <div>
                              <p className="text-sm font-semibold">{tx.description || tx.type || 'Transaction'}</p>
                              <p className="text-xs text-gray-400">
                                {tx.created_at ? new Date(tx.created_at).toLocaleDateString() : ''}
                              </p>
                            </div>
                          </div>
                          <span className={`font-semibold text-sm ${isCredit ? 'text-emerald-600' : 'text-red-600'}`}>
                            {isCredit ? '+' : '-'}KES {Math.abs(tx.amount || 0).toLocaleString()}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              {/* Rewards Tier Progress */}
              <div className="card p-6">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Award className="w-5 h-5 text-teal-600" />
                    Rewards Progress
                  </h2>
                </div>
                <div className="grid md:grid-cols-3 gap-6">
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Current Tier</p>
                    <p className="text-2xl font-bold capitalize">{rewardsLoading ? '...' : currentTier}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Points Earned</p>
                    <p className="text-2xl font-bold">{rewardsLoading ? '...' : currentPoints.toLocaleString()}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mb-1">Tier Benefits</p>
                    <p className="text-sm text-gray-700 dark:text-gray-200">
                      {tierKey === 'platinum' ? 'Maximum rewards, priority support, 10% bonus'
                        : tierKey === 'gold' ? '7% bonus rewards, priority bookings'
                        : tierKey === 'silver' ? '5% bonus rewards, early access'
                        : '2% base rewards on all bookings'}
                    </p>
                  </div>
                </div>
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
                    <span>Progress to next tier</span>
                    <span>{currentPoints} pts</span>
                  </div>
                  <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min((currentPoints / (tierKey === 'platinum' ? 300 : tierKey === 'gold' ? 300 : tierKey === 'silver' ? 150 : 50)) * 100, 100)}%` }}
                      transition={{ duration: 1 }}
                      className="h-full bg-teal-600 rounded-full"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Settings Tab */}
          {activeTab === 'settings' && (
            <div className="space-y-8">
              {/* Personal Info */}
              <div className="card p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold flex items-center gap-2 dark:text-white">
                    <User className="w-5 h-5 text-teal-600" />
                    Personal Information
                  </h2>
                  <button
                    onClick={() => setEditModalOpen(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-teal-100 dark:bg-teal-900/30 text-teal-600 dark:text-teal-400 rounded-lg font-semibold text-sm hover:bg-teal-200 dark:hover:bg-teal-900/50 transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                    Edit
                  </button>
                </div>
                <div className="grid md:grid-cols-2 gap-6">
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Full Name</p>
                    <p className="font-semibold dark:text-white">{displayName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Email</p>
                    <p className="font-semibold dark:text-white">{user?.email}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Role</p>
                    <p className="font-semibold dark:text-white capitalize">{user?.role || 'Member'}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Account Status</p>
                    <p className="font-semibold text-emerald-600">
                      {user?.is_active ? 'Active' : 'Inactive'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Change Password */}
              <div className="card p-6">
                <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                  <Lock className="w-5 h-5 text-teal-600" />
                  Change Password
                </h2>

                {passwordSuccess && (
                  <div className="mb-6 p-4 bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 rounded-lg text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-2">
                    <Check className="w-5 h-5" />
                    Password updated successfully.
                  </div>
                )}

                {changePasswordMutation.isError && (
                  <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                    {(changePasswordMutation.error as any)?.response?.data?.detail || 'Failed to change password.'}
                  </div>
                )}

                <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-md">
                  <div>
                    <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Current Password</label>
                    <div className="relative">
                      <input
                        type={showOldPassword ? 'text' : 'password'}
                        className="input-field pr-12"
                        required
                        value={passwordForm.old_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, old_password: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => setShowOldPassword(!showOldPassword)}
                        className="absolute right-4 top-3.5 text-gray-400 hover:text-gray-600"
                      >
                        {showOldPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2 dark:text-gray-200">New Password</label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        className="input-field pr-12"
                        required
                        minLength={8}
                        value={passwordForm.new_password}
                        onChange={(e) => setPasswordForm({ ...passwordForm, new_password: e.target.value })}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-4 top-3.5 text-gray-400 hover:text-gray-600"
                      >
                        {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    {passwordForm.new_password && pwErrors.length > 0 && (
                      <ul className="mt-2 space-y-1">
                        {pwErrors.map((err) => (
                          <li key={err} className="text-red-500 text-xs flex items-center gap-1">
                            <X className="w-3 h-3 flex-shrink-0" /> {err}
                          </li>
                        ))}
                      </ul>
                    )}
                    {passwordForm.new_password && pwErrors.length === 0 && (
                      <p className="text-emerald-600 text-xs mt-2 flex items-center gap-1">
                        <Check className="w-3 h-3" /> Password meets all requirements
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Confirm New Password</label>
                    <input
                      type="password"
                      className="input-field"
                      required
                      value={passwordForm.confirm_password}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirm_password: e.target.value })}
                    />
                    {passwordForm.confirm_password && passwordForm.new_password !== passwordForm.confirm_password && (
                      <p className="text-red-500 text-xs mt-1">Passwords do not match</p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={
                      changePasswordMutation.isPending ||
                      !passwordForm.old_password ||
                      !passwordForm.new_password ||
                      pwErrors.length > 0 ||
                      passwordForm.new_password !== passwordForm.confirm_password
                    }
                    className="btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {changePasswordMutation.isPending ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Updating...</>
                    ) : (
                      'Update Password'
                    )}
                  </button>
                </form>
              </div>

              {/* Two-Factor Auth */}
              <div className="card p-6">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
                  <Shield className="w-5 h-5 text-teal-600" />
                  Two-Factor Authentication
                </h2>
                <p className="text-gray-600 dark:text-gray-300 text-sm mb-4">
                  Add an extra layer of security to protect your account and funds.
                </p>
                {twoFAEnabled ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-2 text-emerald-600 text-sm font-semibold">
                      <Check className="w-5 h-5" />
                      2FA is enabled on your account
                    </div>
                    {disableTwoFAOpen ? (
                      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 space-y-3">
                        <p className="text-sm text-red-700 dark:text-red-300">
                          Enter your authenticator code to disable 2FA:
                        </p>
                        {twoFAError && (
                          <p className="text-red-600 text-sm">{twoFAError}</p>
                        )}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={disableTwoFACode}
                            onChange={(e) => { setDisableTwoFACode(e.target.value.replace(/\D/g, '').slice(0, 6)); setTwoFAError(null) }}
                            placeholder="000000"
                            className="input-field text-center text-lg tracking-widest font-mono flex-1"
                            autoFocus
                          />
                          <button
                            type="button"
                            onClick={() => disable2FAMutation.mutate(disableTwoFACode)}
                            disabled={disableTwoFACode.length !== 6 || disable2FAMutation.isPending}
                            className="px-4 py-2 bg-red-600 text-white rounded-lg font-semibold text-sm hover:bg-red-700 disabled:opacity-50"
                          >
                            {disable2FAMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Disable'}
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => { setDisableTwoFAOpen(false); setDisableTwoFACode(''); setTwoFAError(null) }}
                          className="text-sm text-gray-500 hover:text-gray-700"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setDisableTwoFAOpen(true)}
                        className="text-sm text-red-600 hover:text-red-700 font-semibold"
                      >
                        Disable 2FA
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setTwoFAModalOpen(true)
                      setTwoFAError(null)
                      setTwoFACode('')
                      setup2FAMutation.mutate()
                    }}
                    disabled={setup2FAMutation.isPending}
                    className="btn-secondary text-sm flex items-center gap-2"
                  >
                    {setup2FAMutation.isPending ? (
                      <><Loader2 className="w-4 h-4 animate-spin" /> Setting up...</>
                    ) : (
                      <>
                        <Smartphone className="w-4 h-4" />
                        Enable 2FA
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Danger Zone */}
              <div className="card p-6 border-red-200 dark:border-red-800">
                <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-red-600">
                  <Trash2 className="w-5 h-5" />
                  Delete Account
                </h2>
                <p className="text-gray-600 dark:text-gray-300 text-sm mb-4">
                  Permanently delete your account and all associated data. This action cannot be undone.
                </p>
                {deleteConfirmOpen ? (
                  <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
                    <p className="text-red-700 dark:text-red-300 text-sm font-semibold mb-3">
                      Are you sure? All your data, savings goals, and bookings will be permanently deleted.
                    </p>
                    {deleteError && (
                      <p className="text-red-600 text-sm mb-3">{deleteError}</p>
                    )}
                    <div className="flex gap-3">
                      <button
                        onClick={() => { setDeleteConfirmOpen(false); setDeleteError(null) }}
                        disabled={deleteLoading}
                        className="px-4 py-2 bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-200 rounded-lg text-sm font-semibold hover:bg-gray-200 dark:hover:bg-gray-600"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={async () => {
                          setDeleteLoading(true)
                          setDeleteError(null)
                          try {
                            await authApi.deleteAccount()
                            logout()
                            navigate('/login')
                          } catch (err: any) {
                            setDeleteError(err?.response?.data?.detail || 'Failed to delete account. Please try again.')
                          } finally {
                            setDeleteLoading(false)
                          }
                        }}
                        disabled={deleteLoading}
                        className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-semibold hover:bg-red-700 disabled:opacity-50 flex items-center gap-2"
                      >
                        {deleteLoading ? (
                          <><Loader2 className="w-4 h-4 animate-spin" /> Deleting...</>
                        ) : (
                          'Yes, Delete My Account'
                        )}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    onClick={() => setDeleteConfirmOpen(true)}
                    className="px-4 py-2 border-2 border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 rounded-lg text-sm font-semibold hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                  >
                    Delete Account
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Notifications Tab */}
          {activeTab === 'notifications' && (
            <div className="card p-6">
              <h2 className="text-xl font-bold mb-6 dark:text-white">Notification Preferences</h2>

              {savePreferencesMutation.isError && (
                <div className="mb-6 p-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                  {(savePreferencesMutation.error as any)?.response?.data?.detail || 'Failed to save preferences.'}
                </div>
              )}

              <div className="space-y-4">
                {[
                  { title: 'Trip Reminders', description: 'Notifications about upcoming trips and check-in dates' },
                  { title: 'Savings Updates', description: 'Progress updates and milestone alerts for your savings goals' },
                  { title: 'Special Offers', description: 'Exclusive deals, flash sales, and promotional offers' },
                  { title: 'Account Security', description: 'Login alerts, password changes, and security notifications' },
                  { title: 'Wallet Activity', description: 'Top-ups, payments, transfers, and balance changes' },
                  { title: 'Community Updates', description: 'New posts, comments, and activity from travelers you follow' },
                ].map((item) => {
                  const key = item.title.toLowerCase().replace(/\s+/g, '_')
                  return (
                    <label key={key} className="flex items-center justify-between p-4 border-2 border-gray-200 dark:border-gray-700 rounded-lg cursor-pointer hover:border-teal-300 transition-colors">
                      <div>
                        <p className="font-semibold text-sm dark:text-white">{item.title}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">{item.description}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifPrefs[key] ?? true}
                        onChange={(e) => setNotifPrefs((prev) => ({ ...prev, [key]: e.target.checked }))}
                        className="w-5 h-5 rounded border-gray-300 dark:border-gray-600 text-teal-600 focus:ring-teal-500"
                      />
                    </label>
                  )
                })}
              </div>
              <div className="mt-6 flex items-center gap-3">
                <button
                  onClick={() => savePreferencesMutation.mutate(notifPrefs)}
                  disabled={savePreferencesMutation.isPending}
                  className="btn-primary text-sm flex items-center gap-2 disabled:opacity-50"
                >
                  {savePreferencesMutation.isPending ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                  ) : (
                    'Save Preferences'
                  )}
                </button>
                {notifSaveSuccess && (
                  <span className="text-emerald-600 text-sm font-semibold flex items-center gap-1">
                    <Check className="w-4 h-4" /> Saved
                  </span>
                )}
              </div>
            </div>
          )}
        </motion.div>

        {/* Logout */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="mt-8 pt-6 border-t dark:border-gray-700 flex justify-between items-center"
        >
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-4 py-2 text-red-600 dark:text-red-400 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg font-semibold text-sm transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Log Out
          </button>
        </motion.div>
      </div>

      {/* 2FA Setup Modal */}
      {twoFAModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6"
          >
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold dark:text-white">Set Up Two-Factor Authentication</h2>
              <button
                onClick={() => {
                  setTwoFAModalOpen(false)
                  setTwoFAQrUrl(null)
                  setTwoFASecret(null)
                  setTwoFACode('')
                  setTwoFAError(null)
                }}
                aria-label="Close 2FA setup"
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {setup2FAMutation.isPending ? (
              <div className="flex flex-col items-center py-8">
                <Loader2 className="w-8 h-8 animate-spin text-teal-600" />
                <p className="text-sm text-gray-500 mt-3">Generating QR code...</p>
              </div>
            ) : twoFAEnabled ? (
              <div className="py-4">
                <div className="text-center mb-4">
                  <div className="w-16 h-16 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Check className="w-8 h-8 text-emerald-600" />
                  </div>
                  <h3 className="text-lg font-bold text-emerald-600 mb-2">2FA Enabled Successfully</h3>
                  <p className="text-sm text-gray-500 dark:text-gray-400">Your account is now protected with two-factor authentication.</p>
                </div>

                {showBackupCodes && twoFABackupCodes.length > 0 && (
                  <div className="mt-4">
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 mb-4">
                      <p className="text-sm font-semibold text-amber-800 dark:text-amber-300 mb-1">Save your backup codes</p>
                      <p className="text-xs text-amber-700 dark:text-amber-400">
                        Store these codes in a safe place. Each code can only be used once to log in if you lose access to your authenticator app.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2 mb-4">
                      {twoFABackupCodes.map((code, i) => (
                        <div key={i} className="bg-gray-50 dark:bg-gray-900 rounded px-3 py-2 font-mono text-sm text-center text-gray-800 dark:text-gray-200 select-all">
                          {code}
                        </div>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(twoFABackupCodes.join('\n'))
                        }}
                        className="flex-1 btn-secondary text-sm"
                      >
                        Copy All
                      </button>
                      <button
                        onClick={() => {
                          const blob = new Blob([`TravelSaver 2FA Backup Codes\n${'='.repeat(30)}\n\n${twoFABackupCodes.join('\n')}\n\nEach code can only be used once.`], { type: 'text/plain' })
                          const url = URL.createObjectURL(blob)
                          const a = document.createElement('a')
                          a.href = url
                          a.download = 'travelsaver-backup-codes.txt'
                          a.click()
                          URL.revokeObjectURL(url)
                        }}
                        className="flex-1 btn-secondary text-sm"
                      >
                        Download
                      </button>
                    </div>
                    <button
                      onClick={() => {
                        setTwoFAModalOpen(false)
                        setTwoFAQrUrl(null)
                        setTwoFASecret(null)
                        setTwoFABackupCodes([])
                        setShowBackupCodes(false)
                      }}
                      className="w-full mt-4 btn-primary text-sm"
                    >
                      I&apos;ve saved my codes
                    </button>
                  </div>
                )}

                {!showBackupCodes && (
                  <button
                    onClick={() => {
                      setTwoFAModalOpen(false)
                      setTwoFAQrUrl(null)
                      setTwoFASecret(null)
                    }}
                    className="w-full mt-4 btn-primary text-sm"
                  >
                    Done
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-5">
                <div>
                  <p className="text-sm text-gray-600 dark:text-gray-300 mb-4">
                    Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.), then enter the 6-digit code to verify.
                  </p>

                  {twoFAQrUrl ? (
                    <div className="flex justify-center mb-4">
                      <div className="bg-white p-3 rounded-lg border-2 border-gray-200">
                        <img src={twoFAQrUrl} alt="2FA QR Code" className="w-48 h-48" />
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-center mb-4">
                      <div className="w-48 h-48 bg-gray-100 dark:bg-gray-700 rounded-lg flex items-center justify-center">
                        <Smartphone className="w-12 h-12 text-gray-400" />
                      </div>
                    </div>
                  )}

                  {twoFASecret && (
                    <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-3 mb-4">
                      <p className="text-xs text-gray-500 dark:text-gray-400 mb-1">Manual entry key:</p>
                      <p className="font-mono text-sm font-semibold text-gray-800 dark:text-gray-200 break-all select-all">{twoFASecret}</p>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Verification Code</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={6}
                    value={twoFACode}
                    onChange={(e) => setTwoFACode(e.target.value.replace(/\D/g, ''))}
                    className="input-field text-center text-2xl tracking-[0.5em] font-mono"
                    placeholder="000000"
                  />
                </div>

                {twoFAError && (
                  <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                    {twoFAError}
                  </div>
                )}

                <button
                  onClick={() => verify2FAMutation.mutate(twoFACode)}
                  disabled={twoFACode.length !== 6 || verify2FAMutation.isPending}
                  className="w-full btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {verify2FAMutation.isPending ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Verifying...</>
                  ) : (
                    <><Shield className="w-4 h-4" /> Verify & Enable 2FA</>
                  )}
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}

      {/* Edit Profile Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-white dark:bg-gray-800 rounded-2xl max-w-md w-full p-6"
          >
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold">Edit Profile</h2>
              <button
                onClick={() => setEditModalOpen(false)}
                aria-label="Close edit profile"
                className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                editProfileMutation.mutate({
                  first_name: editForm.first_name.trim(),
                  last_name: editForm.last_name.trim(),
                  email: editForm.email,
                  phone: editForm.phone || undefined,
                })
              }}
              className="space-y-4"
            >
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">First Name</label>
                  <input
                    type="text"
                    value={editForm.first_name}
                    onChange={(e) => setEditForm({ ...editForm, first_name: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Last Name</label>
                  <input
                    type="text"
                    value={editForm.last_name}
                    onChange={(e) => setEditForm({ ...editForm, last_name: e.target.value })}
                    className="input-field"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Email</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label className="block text-sm font-semibold mb-2 dark:text-gray-200">Phone Number</label>
                <input
                  type="tel"
                  value={editForm.phone}
                  onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                  className="input-field"
                  placeholder="+254 700 000 000"
                />
              </div>
              {editProfileMutation.isError && (
                <div className="p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                  {(editProfileMutation.error as any)?.response?.data?.detail || 'Failed to update profile.'}
                </div>
              )}
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="flex-1 px-4 py-3 border-2 border-gray-300 dark:border-gray-600 rounded-lg font-semibold hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editProfileMutation.isPending}
                  className="flex-1 btn-primary flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {editProfileMutation.isPending ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</>
                  ) : (
                    <><Check className="w-4 h-4" /> Save Changes</>
                  )}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </div>
  )
}
