import React, { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Settings,
  Save,
  Bell,
  Shield,
  CreditCard,
  ToggleLeft,
  AlertTriangle,
  Loader2,
  ChevronDown,
  ChevronUp,
  Globe,
  User,
  Palette,
  Lock,
  Smartphone,
  Mail,
  MessageSquare,
  Eye,
  EyeOff,
  Camera,
  CheckCircle,
} from 'lucide-react'
import { adminApi, profileApi } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import type { Theme } from '../../contexts/ThemeContext'

// ────────────────────────────────────────────────
// Types
// ────────────────────────────────────────────────

interface SystemSettings {
  platformName: string
  supportEmail: string
  defaultCurrency: string
  timezone: string
  minPasswordLength: number
  requireUppercase: boolean
  requireNumbers: boolean
  requireSpecialChars: boolean
  sessionTimeout: number
  maxLoginAttempts: number
  enforce2FA: boolean
  mpesaEnabled: boolean
  cardEnabled: boolean
  paypalEnabled: boolean
  bankEnabled: boolean
  processingFeePercent: number
  processingFeeFixed: number
  minTransactionAmount: number
  maxTransactionAmount: number
  emailTemplatesEnabled: boolean
  smsGateway: string
  smsApiKey: string
  pushNotificationsEnabled: boolean
  featureAIRecommendations: boolean
  featureCommunity: boolean
  featureInsurance: boolean
  featureCarbonTracking: boolean
  featureWeather: boolean
  maintenanceMode: boolean
  maintenanceMessage: string
}

interface ProfileForm {
  first_name: string
  last_name: string
  email: string
}

interface PasswordForm {
  current_password: string
  new_password: string
  confirm_password: string
}

interface NotificationPrefs {
  email_bookings: boolean
  email_support: boolean
  email_system: boolean
  email_marketing: boolean
  push_bookings: boolean
  push_support: boolean
  push_system: boolean
  sms_bookings: boolean
  sms_support: boolean
}

const defaultSettings: SystemSettings = {
  platformName: 'TravelSaver V2',
  supportEmail: 'support@travelsaver.com',
  defaultCurrency: 'USD',
  timezone: 'Africa/Nairobi',
  minPasswordLength: 8,
  requireUppercase: true,
  requireNumbers: true,
  requireSpecialChars: false,
  sessionTimeout: 30,
  maxLoginAttempts: 5,
  enforce2FA: false,
  mpesaEnabled: true,
  cardEnabled: true,
  paypalEnabled: false,
  bankEnabled: true,
  processingFeePercent: 2.5,
  processingFeeFixed: 0.30,
  minTransactionAmount: 1,
  maxTransactionAmount: 100000,
  emailTemplatesEnabled: true,
  smsGateway: 'africastalking',
  smsApiKey: '',
  pushNotificationsEnabled: true,
  featureAIRecommendations: true,
  featureCommunity: true,
  featureInsurance: false,
  featureCarbonTracking: false,
  featureWeather: true,
  maintenanceMode: false,
  maintenanceMessage: 'We are currently performing scheduled maintenance. Please check back soon.',
}

const defaultNotifPrefs: NotificationPrefs = {
  email_bookings: true,
  email_support: true,
  email_system: true,
  email_marketing: false,
  push_bookings: true,
  push_support: true,
  push_system: true,
  sms_bookings: false,
  sms_support: false,
}

// ────────────────────────────────────────────────
// Shared components
// ────────────────────────────────────────────────

function CollapsibleSection({
  title,
  icon: Icon,
  children,
  defaultOpen = false,
}: {
  title: string
  icon: React.ComponentType<any>
  children: React.ReactNode
  defaultOpen?: boolean
}) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="card">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full"
      >
        <div className="flex items-center gap-3">
          <Icon size={20} className="text-primary-700" />
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            {title}
          </h3>
        </div>
        {open ? (
          <ChevronUp size={20} className="text-secondary-500" />
        ) : (
          <ChevronDown size={20} className="text-secondary-500" />
        )}
      </button>
      {open && <div className="mt-6 space-y-4">{children}</div>}
    </div>
  )
}

function SuccessMessage({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm bg-green-50 dark:bg-green-900/20 px-3 py-2 rounded-lg">
      <CheckCircle size={16} />
      {message}
    </div>
  )
}

function ErrorMessage({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 text-red-600 dark:text-red-400 text-sm bg-red-50 dark:bg-red-900/20 px-3 py-2 rounded-lg">
      <AlertTriangle size={16} />
      {message}
    </div>
  )
}

// ────────────────────────────────────────────────
// Tabs
// ────────────────────────────────────────────────

type Tab = 'profile' | 'notifications' | 'appearance' | 'security' | 'system'

const tabs: { key: Tab; label: string; icon: React.ComponentType<any> }[] = [
  { key: 'profile', label: 'Profile', icon: User },
  { key: 'notifications', label: 'Notifications', icon: Bell },
  { key: 'appearance', label: 'Appearance', icon: Palette },
  { key: 'security', label: 'Security', icon: Shield },
  { key: 'system', label: 'System', icon: Settings },
]

// ────────────────────────────────────────────────
// Main component
// ────────────────────────────────────────────────

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('profile')
  const { user } = useAuth()
  const { theme, setTheme } = useTheme()
  const queryClient = useQueryClient()

  // ── Profile state ──
  const [profileForm, setProfileForm] = useState<ProfileForm>({
    first_name: user?.first_name || '',
    last_name: user?.last_name || '',
    email: user?.email || '',
  })
  const [profileSuccess, setProfileSuccess] = useState('')
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    if (user) {
      setProfileForm({
        first_name: user.first_name,
        last_name: user.last_name,
        email: user.email,
      })
    }
  }, [user])

  const profileMutation = useMutation({
    mutationFn: (data: ProfileForm) => profileApi.update(data),
    onSuccess: () => {
      setProfileError('')
      setProfileSuccess('Profile updated successfully.')
      setTimeout(() => setProfileSuccess(''), 4000)
    },
    onError: (err: any) => {
      setProfileSuccess('')
      setProfileError(err?.response?.data?.detail || err.message || 'Failed to update profile.')
    },
  })

  // ── Password state ──
  const [pwForm, setPwForm] = useState<PasswordForm>({
    current_password: '',
    new_password: '',
    confirm_password: '',
  })
  const [showCurrentPw, setShowCurrentPw] = useState(false)
  const [showNewPw, setShowNewPw] = useState(false)
  const [showConfirmPw, setShowConfirmPw] = useState(false)
  const [pwSuccess, setPwSuccess] = useState('')
  const [pwError, setPwError] = useState('')

  const pwMutation = useMutation({
    mutationFn: (data: { current_password: string; new_password: string }) =>
      profileApi.changePassword({ old_password: data.current_password, new_password: data.new_password }),
    onSuccess: () => {
      setPwSuccess('Password changed successfully.')
      setPwError('')
      setPwForm({ current_password: '', new_password: '', confirm_password: '' })
      setTimeout(() => setPwSuccess(''), 4000)
    },
    onError: (err: any) => {
      setPwError(err?.response?.data?.detail || err.message || 'Failed to change password')
    },
  })

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setPwError('')
    if (pwForm.new_password.length < 8) {
      setPwError('Password must be at least 8 characters.')
      return
    }
    if (!/[A-Z]/.test(pwForm.new_password)) {
      setPwError('Password must contain at least one uppercase letter.')
      return
    }
    if (!/[a-z]/.test(pwForm.new_password)) {
      setPwError('Password must contain at least one lowercase letter.')
      return
    }
    if (!/\d/.test(pwForm.new_password)) {
      setPwError('Password must contain at least one digit.')
      return
    }
    if (pwForm.new_password !== pwForm.confirm_password) {
      setPwError('Passwords do not match.')
      return
    }
    pwMutation.mutate({
      current_password: pwForm.current_password,
      new_password: pwForm.new_password,
    })
  }

  // ── 2FA state ──
  const [twoFAEnabled, setTwoFAEnabled] = useState(!!user?.two_factor_enabled)

  useEffect(() => {
    if (user?.two_factor_enabled !== undefined) {
      setTwoFAEnabled(!!user.two_factor_enabled)
    }
  }, [user])

  const enable2FAMutation = useMutation({
    mutationFn: () => profileApi.enable2FA(),
    onSuccess: () => setTwoFAEnabled(true),
  })

  // ── Notification preferences ──
  const [notifPrefs, setNotifPrefs] = useState<NotificationPrefs>(defaultNotifPrefs)
  const [notifSuccess, setNotifSuccess] = useState('')

  const { data: notifPrefsData } = useQuery({
    queryKey: ['notification-prefs'],
    queryFn: () => profileApi.getNotificationPrefs(),
    enabled: activeTab === 'notifications',
  })

  useEffect(() => {
    if (notifPrefsData?.data) {
      setNotifPrefs({ ...defaultNotifPrefs, ...notifPrefsData.data })
    }
  }, [notifPrefsData])

  const notifPrefsMutation = useMutation({
    mutationFn: (data: NotificationPrefs) => profileApi.updateNotificationPrefs(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notification-prefs'] })
      setNotifSuccess('Notification preferences saved.')
      setTimeout(() => setNotifSuccess(''), 4000)
    },
  })

  const handleNotifToggle = (key: keyof NotificationPrefs) => {
    setNotifPrefs((prev) => ({ ...prev, [key]: !prev[key] }))
  }

  // ── System settings state ──
  const [settings, setSettings] = useState<SystemSettings>(defaultSettings)
  const [showConfirm, setShowConfirm] = useState(false)

  const { data: sysData, isLoading: sysLoading, error: sysError } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminApi.settings(),
    enabled: activeTab === 'system',
  })

  const saveMutation = useMutation({
    mutationFn: (payload: SystemSettings) => adminApi.updateSettings(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] })
      setShowConfirm(false)
    },
  })

  useEffect(() => {
    if (sysData?.data) {
      setSettings({ ...defaultSettings, ...sysData.data })
    }
  }, [sysData])

  const handleSysChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target
    if (type === 'checkbox') {
      setSettings({ ...settings, [name]: (e.target as HTMLInputElement).checked })
    } else if (type === 'number') {
      setSettings({ ...settings, [name]: value === '' ? '' : Number(value) } as unknown as SystemSettings)
    } else {
      setSettings({ ...settings, [name]: value })
    }
  }

  // ────────────────────────────────────────────────
  // Render helpers per tab
  // ────────────────────────────────────────────────

  const renderProfile = () => (
    <div className="space-y-6">
      {/* Avatar */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
          <User size={20} className="text-primary-700" />
          Profile Information
        </h3>

        <div className="flex items-center gap-6 mb-6">
          <div className="relative">
            <img
              src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=${user?.email}`}
              alt="Avatar"
              className="w-20 h-20 rounded-full border-4 border-gray-200 dark:border-secondary-600"
            />
            <button
              className="absolute -bottom-1 -right-1 p-1.5 bg-primary-700 text-white rounded-full hover:bg-primary-800 transition-colors shadow-lg"
              title="Change avatar"
            >
              <Camera size={14} />
            </button>
          </div>
          <div>
            <p className="text-lg font-semibold text-secondary-900 dark:text-white">
              {user?.first_name} {user?.last_name}
            </p>
            <p className="text-sm text-secondary-500 dark:text-gray-400 capitalize">{user?.role?.replace('_', ' ')}</p>
            <p className="text-sm text-secondary-400 dark:text-gray-500">{user?.email}</p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault()
            profileMutation.mutate(profileForm)
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                First Name
              </label>
              <input
                type="text"
                value={profileForm.first_name}
                onChange={(e) => setProfileForm({ ...profileForm, first_name: e.target.value })}
                className="input-field"
                required
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Last Name
              </label>
              <input
                type="text"
                value={profileForm.last_name}
                onChange={(e) => setProfileForm({ ...profileForm, last_name: e.target.value })}
                className="input-field"
                required
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Email Address
            </label>
            <input
              type="email"
              value={profileForm.email}
              onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
              className="input-field"
              required
            />
          </div>

          {profileSuccess && <SuccessMessage message={profileSuccess} />}
          {profileError && <ErrorMessage message={profileError} />}

          <button
            type="submit"
            disabled={profileMutation.isPending}
            className="btn-primary flex items-center gap-2"
          >
            {profileMutation.isPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Save size={16} />
            )}
            Save Profile
          </button>
        </form>
      </div>
    </div>
  )

  const renderNotifications = () => (
    <div className="space-y-6">
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
          <Mail size={20} className="text-primary-700" />
          Email Notifications
        </h3>
        <div className="space-y-3">
          {([
            { key: 'email_bookings' as const, label: 'Booking Updates', desc: 'New bookings, confirmations, and cancellations' },
            { key: 'email_support' as const, label: 'Support Tickets', desc: 'New tickets, escalations, and replies' },
            { key: 'email_system' as const, label: 'System Alerts', desc: 'Health checks, errors, and maintenance notices' },
            { key: 'email_marketing' as const, label: 'Marketing & Reports', desc: 'Weekly reports, analytics summaries' },
          ]).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
            >
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white">{item.label}</p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{item.desc}</p>
              </div>
              <div className="relative">
                <input
                  type="checkbox"
                  checked={notifPrefs[item.key]}
                  onChange={() => handleNotifToggle(item.key)}
                  className="sr-only"
                />
                <div className={`w-11 h-6 rounded-full transition-colors ${
                  notifPrefs[item.key] ? 'bg-primary-700' : 'bg-gray-300 dark:bg-secondary-600'
                }`}>
                  <div className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform mt-0.5 ${
                    notifPrefs[item.key] ? 'translate-x-[22px]' : 'translate-x-0.5'
                  }`} />
                </div>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
          <Smartphone size={20} className="text-primary-700" />
          Push Notifications
        </h3>
        <div className="space-y-3">
          {([
            { key: 'push_bookings' as const, label: 'Booking Alerts', desc: 'Real-time booking notifications' },
            { key: 'push_support' as const, label: 'Support Alerts', desc: 'Urgent ticket and chat notifications' },
            { key: 'push_system' as const, label: 'System Alerts', desc: 'Critical system notifications' },
          ]).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
            >
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white">{item.label}</p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{item.desc}</p>
              </div>
              <div className="relative">
                <input
                  type="checkbox"
                  checked={notifPrefs[item.key]}
                  onChange={() => handleNotifToggle(item.key)}
                  className="sr-only"
                />
                <div className={`w-11 h-6 rounded-full transition-colors ${
                  notifPrefs[item.key] ? 'bg-primary-700' : 'bg-gray-300 dark:bg-secondary-600'
                }`}>
                  <div className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform mt-0.5 ${
                    notifPrefs[item.key] ? 'translate-x-[22px]' : 'translate-x-0.5'
                  }`} />
                </div>
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
          <MessageSquare size={20} className="text-primary-700" />
          SMS Notifications
        </h3>
        <div className="space-y-3">
          {([
            { key: 'sms_bookings' as const, label: 'Booking SMS', desc: 'SMS for high-value bookings' },
            { key: 'sms_support' as const, label: 'Support SMS', desc: 'SMS for escalated tickets' },
          ]).map((item) => (
            <label
              key={item.key}
              className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
            >
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white">{item.label}</p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{item.desc}</p>
              </div>
              <div className="relative">
                <input
                  type="checkbox"
                  checked={notifPrefs[item.key]}
                  onChange={() => handleNotifToggle(item.key)}
                  className="sr-only"
                />
                <div className={`w-11 h-6 rounded-full transition-colors ${
                  notifPrefs[item.key] ? 'bg-primary-700' : 'bg-gray-300 dark:bg-secondary-600'
                }`}>
                  <div className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform mt-0.5 ${
                    notifPrefs[item.key] ? 'translate-x-[22px]' : 'translate-x-0.5'
                  }`} />
                </div>
              </div>
            </label>
          ))}
        </div>
      </div>

      {notifSuccess && <SuccessMessage message={notifSuccess} />}
      {notifPrefsMutation.isError && (
        <ErrorMessage message={(notifPrefsMutation.error as Error).message} />
      )}

      <button
        onClick={() => notifPrefsMutation.mutate(notifPrefs)}
        disabled={notifPrefsMutation.isPending}
        className="btn-primary flex items-center gap-2"
      >
        {notifPrefsMutation.isPending ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <Save size={16} />
        )}
        Save Notification Preferences
      </button>
    </div>
  )

  const renderAppearance = () => {
    const themes: { key: Theme; label: string; colors: string }[] = [
      { key: 'light', label: 'Light', colors: 'bg-white border-gray-300' },
      { key: 'dark', label: 'Dark', colors: 'bg-gray-900 border-gray-700' },
      { key: 'ocean', label: 'Ocean', colors: 'bg-blue-900 border-blue-700' },
      { key: 'sunset', label: 'Sunset', colors: 'bg-orange-900 border-orange-700' },
      { key: 'forest', label: 'Forest', colors: 'bg-green-900 border-green-700' },
    ]

    return (
      <div className="space-y-6">
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
            <Palette size={20} className="text-primary-700" />
            Theme Selection
          </h3>
          <p className="text-sm text-secondary-500 dark:text-gray-400 mb-4">
            Choose a theme for the admin portal. Your selection is saved locally.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
            {themes.map((t) => (
              <button
                key={t.key}
                onClick={() => setTheme(t.key)}
                className={`relative flex flex-col items-center gap-3 p-4 rounded-xl border-2 transition-all ${
                  theme === t.key
                    ? 'border-primary-700 ring-2 ring-primary-500/30 shadow-lg'
                    : 'border-gray-200 dark:border-secondary-700 hover:border-gray-300 dark:hover:border-secondary-600'
                }`}
              >
                <div className={`w-12 h-12 rounded-full border-2 ${t.colors}`} />
                <span className={`text-sm font-medium ${
                  theme === t.key
                    ? 'text-primary-700'
                    : 'text-secondary-700 dark:text-gray-300'
                }`}>
                  {t.label}
                </span>
                {theme === t.key && (
                  <CheckCircle size={18} className="absolute top-2 right-2 text-primary-700" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    )
  }

  const renderSecurity = () => (
    <div className="space-y-6">
      {/* Change Password */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
          <Lock size={20} className="text-primary-700" />
          Change Password
        </h3>
        <form onSubmit={handlePasswordSubmit} className="space-y-4 max-w-lg">
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Current Password
            </label>
            <div className="relative">
              <input
                type={showCurrentPw ? 'text' : 'password'}
                value={pwForm.current_password}
                onChange={(e) => setPwForm({ ...pwForm, current_password: e.target.value })}
                className="input-field pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw(!showCurrentPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showCurrentPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              New Password
            </label>
            <div className="relative">
              <input
                type={showNewPw ? 'text' : 'password'}
                value={pwForm.new_password}
                onChange={(e) => setPwForm({ ...pwForm, new_password: e.target.value })}
                className="input-field pr-10"
                required
                minLength={8}
              />
              <button
                type="button"
                onClick={() => setShowNewPw(!showNewPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showNewPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            {/* Password strength indicator */}
            {pwForm.new_password.length > 0 && (() => {
              let score = 0
              if (pwForm.new_password.length >= 8) score++
              if (/[A-Z]/.test(pwForm.new_password)) score++
              if (/[a-z]/.test(pwForm.new_password)) score++
              if (/\d/.test(pwForm.new_password)) score++
              if (/[^A-Za-z0-9]/.test(pwForm.new_password)) score++
              const strengthLabel = score <= 1 ? 'Weak' : score <= 2 ? 'Fair' : score <= 3 ? 'Good' : score <= 4 ? 'Strong' : 'Very Strong'
              const strengthColor = score <= 1 ? 'bg-red-500' : score <= 2 ? 'bg-orange-500' : score <= 3 ? 'bg-yellow-500' : score <= 4 ? 'bg-green-500' : 'bg-green-600'
              const strengthTextColor = score <= 1 ? 'text-red-600 dark:text-red-400' : score <= 2 ? 'text-orange-600 dark:text-orange-400' : score <= 3 ? 'text-yellow-600 dark:text-yellow-400' : 'text-green-600 dark:text-green-400'
              return (
                <div className="mt-2">
                  <div className="flex gap-1 mb-1">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <div key={i} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= score ? strengthColor : 'bg-gray-200 dark:bg-secondary-600'}`} />
                    ))}
                  </div>
                  <div className="flex justify-between items-center">
                    <p className={`text-xs font-medium ${strengthTextColor}`}>{strengthLabel}</p>
                    <p className="text-xs text-secondary-400 dark:text-gray-500">
                      {pwForm.new_password.length < 8 ? `${8 - pwForm.new_password.length} more chars needed` : '8+ chars'}
                    </p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <p className={`text-xs ${/[A-Z]/.test(pwForm.new_password) ? 'text-green-600 dark:text-green-400' : 'text-secondary-400 dark:text-gray-500'}`}>
                      {/[A-Z]/.test(pwForm.new_password) ? '\u2713' : '\u2022'} Uppercase letter
                    </p>
                    <p className={`text-xs ${/[a-z]/.test(pwForm.new_password) ? 'text-green-600 dark:text-green-400' : 'text-secondary-400 dark:text-gray-500'}`}>
                      {/[a-z]/.test(pwForm.new_password) ? '\u2713' : '\u2022'} Lowercase letter
                    </p>
                    <p className={`text-xs ${/\d/.test(pwForm.new_password) ? 'text-green-600 dark:text-green-400' : 'text-secondary-400 dark:text-gray-500'}`}>
                      {/\d/.test(pwForm.new_password) ? '\u2713' : '\u2022'} Digit
                    </p>
                  </div>
                </div>
              )
            })()}
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Confirm New Password
            </label>
            <div className="relative">
              <input
                type={showConfirmPw ? 'text' : 'password'}
                value={pwForm.confirm_password}
                onChange={(e) => setPwForm({ ...pwForm, confirm_password: e.target.value })}
                className="input-field pr-10"
                required
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw(!showConfirmPw)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showConfirmPw ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          {pwSuccess && <SuccessMessage message={pwSuccess} />}
          {pwError && <ErrorMessage message={pwError} />}

          <button
            type="submit"
            disabled={pwMutation.isPending}
            className="btn-primary flex items-center gap-2"
          >
            {pwMutation.isPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Lock size={16} />
            )}
            Change Password
          </button>
        </form>
      </div>

      {/* Two-Factor Authentication */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
          <Smartphone size={20} className="text-primary-700" />
          Two-Factor Authentication (2FA)
        </h3>
        <div className={`p-4 rounded-lg border ${
          twoFAEnabled
            ? 'border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/20'
            : 'border-yellow-200 dark:border-yellow-800 bg-yellow-50 dark:bg-yellow-900/20'
        }`}>
          <div className="flex items-center justify-between">
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">
                {twoFAEnabled ? '2FA is enabled' : '2FA is not enabled'}
              </p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                {twoFAEnabled
                  ? 'Your account is protected with two-factor authentication.'
                  : 'Add an extra layer of security to your account using an authenticator app.'}
              </p>
            </div>
            <button
              onClick={() => {
                if (!twoFAEnabled) {
                  enable2FAMutation.mutate()
                }
              }}
              disabled={enable2FAMutation.isPending || twoFAEnabled}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                twoFAEnabled
                  ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 cursor-default'
                  : 'bg-primary-700 text-white hover:bg-primary-800'
              }`}
            >
              {enable2FAMutation.isPending ? (
                <Loader2 size={16} className="animate-spin" />
              ) : twoFAEnabled ? (
                'Enabled'
              ) : (
                'Enable 2FA'
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Active Sessions info */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white flex items-center gap-3 mb-6">
          <Shield size={20} className="text-primary-700" />
          Account Security
        </h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg">
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">Current Session</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                Logged in as {user?.email}
              </p>
            </div>
            <span className="px-2 py-1 text-xs font-medium bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 rounded-full">
              Active
            </span>
          </div>
        </div>
      </div>
    </div>
  )

  const renderSystem = () => {
    if (sysLoading) {
      return (
        <div className="flex items-center justify-center h-96">
          <Loader2 className="animate-spin text-primary-700" size={48} />
        </div>
      )
    }

    if (sysError) {
      return (
        <div className="card text-center py-12">
          <p className="text-red-600 text-lg mb-2">Failed to load settings</p>
          <p className="text-secondary-500 dark:text-gray-400 text-sm">
            {(sysError as Error).message}
          </p>
        </div>
      )
    }

    return (
      <div className="space-y-6">
        {/* General Settings */}
        <CollapsibleSection title="General Settings" icon={Globe} defaultOpen>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Platform Name</label>
            <input type="text" name="platformName" value={settings.platformName} onChange={handleSysChange} className="input-field" />
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Support Email</label>
            <input type="email" name="supportEmail" value={settings.supportEmail} onChange={handleSysChange} className="input-field" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Default Currency</label>
              <select name="defaultCurrency" value={settings.defaultCurrency} onChange={handleSysChange} className="input-field">
                <option value="USD">USD - US Dollar</option>
                <option value="KES">KES - Kenyan Shilling</option>
                <option value="EUR">EUR - Euro</option>
                <option value="GBP">GBP - British Pound</option>
                <option value="ZAR">ZAR - South African Rand</option>
                <option value="NGN">NGN - Nigerian Naira</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Timezone</label>
              <select name="timezone" value={settings.timezone} onChange={handleSysChange} className="input-field">
                <option value="Africa/Nairobi">Africa/Nairobi (EAT)</option>
                <option value="Africa/Lagos">Africa/Lagos (WAT)</option>
                <option value="Africa/Johannesburg">Africa/Johannesburg (SAST)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York (EST)</option>
                <option value="Europe/London">Europe/London (GMT)</option>
                <option value="Asia/Dubai">Asia/Dubai (GST)</option>
              </select>
            </div>
          </div>
        </CollapsibleSection>

        {/* Security Settings */}
        <CollapsibleSection title="Security Policies" icon={Shield}>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Minimum Password Length</label>
              <input type="number" name="minPasswordLength" value={settings.minPasswordLength} onChange={handleSysChange} min={6} max={32} className="input-field" />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Session Timeout (minutes)</label>
              <input type="number" name="sessionTimeout" value={settings.sessionTimeout} onChange={handleSysChange} min={5} max={480} className="input-field" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Max Login Attempts</label>
            <input type="number" name="maxLoginAttempts" value={settings.maxLoginAttempts} onChange={handleSysChange} min={3} max={20} className="input-field w-1/2" />
          </div>
          <p className="text-sm font-medium text-secondary-700 dark:text-gray-300">Password Complexity</p>
          {[
            { name: 'requireUppercase', label: 'Require Uppercase Letters', desc: 'At least one uppercase character' },
            { name: 'requireNumbers', label: 'Require Numbers', desc: 'At least one numeric character' },
            { name: 'requireSpecialChars', label: 'Require Special Characters', desc: 'At least one special character (!@#$%...)' },
          ].map((item) => (
            <label key={item.name} className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
              <input type="checkbox" name={item.name} checked={settings[item.name as keyof SystemSettings] as boolean} onChange={handleSysChange} className="w-4 h-4 rounded border-gray-300 text-primary-700" />
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white">{item.label}</p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{item.desc}</p>
              </div>
            </label>
          ))}
          <label className="flex items-center gap-3 p-4 border border-yellow-200 dark:border-yellow-700 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg hover:bg-yellow-100 dark:hover:bg-yellow-900/30 transition-all cursor-pointer">
            <input type="checkbox" name="enforce2FA" checked={settings.enforce2FA} onChange={handleSysChange} className="w-4 h-4 rounded border-gray-300 text-primary-700" />
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">Enforce 2FA for All Users</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">Require two-factor authentication for all user accounts</p>
            </div>
          </label>
        </CollapsibleSection>

        {/* Payment Settings */}
        <CollapsibleSection title="Payment Settings" icon={CreditCard}>
          <p className="text-sm font-medium text-secondary-700 dark:text-gray-300">Active Payment Gateways</p>
          {[
            { name: 'mpesaEnabled', label: 'M-Pesa', desc: 'Mobile money payments via Safaricom M-Pesa' },
            { name: 'cardEnabled', label: 'Credit/Debit Card', desc: 'Visa, Mastercard, and AMEX payments' },
            { name: 'paypalEnabled', label: 'PayPal', desc: 'PayPal and PayPal Credit payments' },
            { name: 'bankEnabled', label: 'Bank Transfer', desc: 'Direct bank transfers and EFT' },
          ].map((gw) => (
            <label key={gw.name} className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
              <input type="checkbox" name={gw.name} checked={settings[gw.name as keyof SystemSettings] as boolean} onChange={handleSysChange} className="w-4 h-4 rounded border-gray-300 text-primary-700" />
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white">{gw.label}</p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{gw.desc}</p>
              </div>
            </label>
          ))}
          <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
            <p className="text-sm font-medium text-secondary-700 dark:text-gray-300 mb-4">Processing Fees</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Fee Percentage (%)</label>
                <input type="number" name="processingFeePercent" value={settings.processingFeePercent} onChange={handleSysChange} step={0.1} min={0} max={10} className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Fixed Fee (USD)</label>
                <input type="number" name="processingFeeFixed" value={settings.processingFeeFixed} onChange={handleSysChange} step={0.01} min={0} className="input-field" />
              </div>
            </div>
          </div>
          <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
            <p className="text-sm font-medium text-secondary-700 dark:text-gray-300 mb-4">Transaction Limits</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Minimum Transaction Amount</label>
                <input type="number" name="minTransactionAmount" value={settings.minTransactionAmount} onChange={handleSysChange} min={0} className="input-field" />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Maximum Transaction Amount</label>
                <input type="number" name="maxTransactionAmount" value={settings.maxTransactionAmount} onChange={handleSysChange} min={1} className="input-field" />
              </div>
            </div>
          </div>
        </CollapsibleSection>

        {/* System Notification Settings */}
        <CollapsibleSection title="System Notification Config" icon={Bell}>
          <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
            <input type="checkbox" name="emailTemplatesEnabled" checked={settings.emailTemplatesEnabled} onChange={handleSysChange} className="w-4 h-4 rounded border-gray-300 text-primary-700" />
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">Email Templates</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">Enable customizable email templates for transactional emails</p>
            </div>
          </label>
          <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
            <p className="text-sm font-medium text-secondary-700 dark:text-gray-300 mb-4">SMS Gateway Configuration</p>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">SMS Gateway</label>
                <select name="smsGateway" value={settings.smsGateway} onChange={handleSysChange} className="input-field">
                  <option value="africastalking">Africa&apos;s Talking</option>
                  <option value="twilio">Twilio</option>
                  <option value="vonage">Vonage</option>
                  <option value="none">Disabled</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">API Key</label>
                <input type="password" name="smsApiKey" value={settings.smsApiKey} onChange={handleSysChange} placeholder="Enter API key..." className="input-field" />
              </div>
            </div>
          </div>
          <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
            <input type="checkbox" name="pushNotificationsEnabled" checked={settings.pushNotificationsEnabled} onChange={handleSysChange} className="w-4 h-4 rounded border-gray-300 text-primary-700" />
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">Push Notifications</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">Enable push notifications for mobile and web clients</p>
            </div>
          </label>
        </CollapsibleSection>

        {/* Feature Flags */}
        <CollapsibleSection title="Feature Flags" icon={ToggleLeft}>
          {[
            { name: 'featureAIRecommendations', label: 'AI Recommendations', desc: 'AI-powered trip and destination recommendations' },
            { name: 'featureCommunity', label: 'Community', desc: 'User forums, reviews, and social features' },
            { name: 'featureInsurance', label: 'Travel Insurance', desc: 'Integrated travel insurance purchasing' },
            { name: 'featureCarbonTracking', label: 'Carbon Tracking', desc: 'Track and offset carbon emissions from travel' },
            { name: 'featureWeather', label: 'Weather Integration', desc: 'Real-time weather data for destinations' },
          ].map((feature) => (
            <label key={feature.name} className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white">{feature.label}</p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{feature.desc}</p>
              </div>
              <div className="relative">
                <input type="checkbox" name={feature.name} checked={settings[feature.name as keyof SystemSettings] as boolean} onChange={handleSysChange} className="sr-only" />
                <div className={`w-11 h-6 rounded-full transition-colors ${settings[feature.name as keyof SystemSettings] ? 'bg-primary-700' : 'bg-gray-300 dark:bg-secondary-600'}`}>
                  <div className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform mt-0.5 ${settings[feature.name as keyof SystemSettings] ? 'translate-x-[22px]' : 'translate-x-0.5'}`} />
                </div>
              </div>
            </label>
          ))}
        </CollapsibleSection>

        {/* Maintenance Mode */}
        <CollapsibleSection title="Maintenance Mode" icon={AlertTriangle}>
          <label className="flex items-center gap-3 p-4 border border-red-200 dark:border-red-700 bg-red-50 dark:bg-red-900/20 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 transition-all cursor-pointer">
            <input type="checkbox" name="maintenanceMode" checked={settings.maintenanceMode} onChange={handleSysChange} className="w-4 h-4 rounded border-gray-300 text-red-600" />
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">Enable Maintenance Mode</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">Take the platform offline for maintenance. Only admins can access.</p>
            </div>
          </label>
          {settings.maintenanceMode && (
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">Maintenance Message</label>
              <textarea name="maintenanceMessage" value={settings.maintenanceMessage} onChange={handleSysChange} rows={3} className="input-field" placeholder="Message displayed to users during maintenance..." />
            </div>
          )}
        </CollapsibleSection>

        {/* Save Button */}
        <div className="flex items-center gap-3">
          <button onClick={() => setShowConfirm(true)} disabled={saveMutation.isPending} className="btn-primary flex items-center gap-2">
            {saveMutation.isPending ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />}
            {saveMutation.isPending ? 'Saving...' : 'Save All Settings'}
          </button>
          <button
            onClick={() => {
              if (sysData?.data) {
                setSettings({ ...defaultSettings, ...sysData.data })
              } else {
                setSettings(defaultSettings)
              }
            }}
            className="btn-secondary"
          >
            Reset
          </button>
        </div>

        {saveMutation.isSuccess && <SuccessMessage message="All settings saved successfully." />}
        {saveMutation.isError && <ErrorMessage message={(saveMutation.error as Error).message} />}

        {/* Confirmation Modal */}
        {showConfirm && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white dark:bg-secondary-800 rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
              <div className="flex items-center gap-3 mb-4">
                <Settings size={24} className="text-primary-700" />
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Confirm Settings Update</h3>
              </div>
              <p className="text-secondary-600 dark:text-gray-400 text-sm mb-6">
                Are you sure you want to save these settings? Changes will take effect immediately across the platform.
              </p>
              <div className="flex gap-3 justify-end">
                <button onClick={() => setShowConfirm(false)} className="btn-secondary">Cancel</button>
                <button onClick={() => saveMutation.mutate(settings)} disabled={saveMutation.isPending} className="btn-primary flex items-center gap-2">
                  {saveMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                  Confirm & Save
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ────────────────────────────────────────────────
  // Main render
  // ────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Settings</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Manage your profile, preferences, security, and platform configuration
        </p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-1 bg-gray-100 dark:bg-secondary-700 rounded-xl p-1 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${
                activeTab === tab.key
                  ? 'bg-white dark:bg-secondary-800 text-primary-700 shadow-sm'
                  : 'text-secondary-600 dark:text-gray-400 hover:text-secondary-900 dark:hover:text-white'
              }`}
            >
              <Icon size={16} />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* Tab Content */}
      {activeTab === 'profile' && renderProfile()}
      {activeTab === 'notifications' && renderNotifications()}
      {activeTab === 'appearance' && renderAppearance()}
      {activeTab === 'security' && renderSecurity()}
      {activeTab === 'system' && renderSystem()}
    </div>
  )
}
