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
} from 'lucide-react'
import { adminApi } from '../../services/api'

interface SystemSettings {
  // General
  platformName: string
  supportEmail: string
  defaultCurrency: string
  timezone: string

  // Security
  minPasswordLength: number
  requireUppercase: boolean
  requireNumbers: boolean
  requireSpecialChars: boolean
  sessionTimeout: number
  maxLoginAttempts: number
  enforce2FA: boolean

  // Payment
  mpesaEnabled: boolean
  cardEnabled: boolean
  paypalEnabled: boolean
  bankEnabled: boolean
  processingFeePercent: number
  processingFeeFixed: number
  minTransactionAmount: number
  maxTransactionAmount: number

  // Notifications
  emailTemplatesEnabled: boolean
  smsGateway: string
  smsApiKey: string
  pushNotificationsEnabled: boolean

  // Feature Flags
  featureAIRecommendations: boolean
  featureCommunity: boolean
  featureInsurance: boolean
  featureCarbonTracking: boolean
  featureWeather: boolean

  // Maintenance
  maintenanceMode: boolean
  maintenanceMessage: string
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

export default function SettingsPage() {
  const [settings, setSettings] = useState<SystemSettings>(defaultSettings)
  const [showConfirm, setShowConfirm] = useState(false)
  const queryClient = useQueryClient()

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminApi.settings(),
  })

  const saveMutation = useMutation({
    mutationFn: (payload: SystemSettings) => adminApi.updateSettings(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] })
      setShowConfirm(false)
    },
  })

  useEffect(() => {
    if (data?.data) {
      setSettings({ ...defaultSettings, ...data.data })
    }
  }, [data])

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target
    if (type === 'checkbox') {
      setSettings({
        ...settings,
        [name]: (e.target as HTMLInputElement).checked,
      })
    } else if (type === 'number') {
      setSettings({
        ...settings,
        [name]: value === '' ? '' : Number(value),
      } as unknown as SystemSettings)
    } else {
      setSettings({ ...settings, [name]: value })
    }
  }

  const handleSave = () => {
    setShowConfirm(true)
  }

  const confirmSave = () => {
    saveMutation.mutate(settings)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="animate-spin text-primary-700" size={48} />
      </div>
    )
  }

  if (error) {
    return (
      <div className="card text-center py-12">
        <p className="text-red-600 text-lg mb-2">Failed to load settings</p>
        <p className="text-secondary-500 dark:text-gray-400 text-sm">
          {(error as Error).message}
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
          System Settings
        </h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Configure platform settings, security, payments, and feature flags
        </p>
      </div>

      {/* General Settings */}
      <CollapsibleSection title="General Settings" icon={Globe} defaultOpen>
        <div>
          <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
            Platform Name
          </label>
          <input
            type="text"
            name="platformName"
            value={settings.platformName}
            onChange={handleChange}
            className="input-field"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
            Support Email
          </label>
          <input
            type="email"
            name="supportEmail"
            value={settings.supportEmail}
            onChange={handleChange}
            className="input-field"
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Default Currency
            </label>
            <select
              name="defaultCurrency"
              value={settings.defaultCurrency}
              onChange={handleChange}
              className="input-field"
            >
              <option value="USD">USD - US Dollar</option>
              <option value="KES">KES - Kenyan Shilling</option>
              <option value="EUR">EUR - Euro</option>
              <option value="GBP">GBP - British Pound</option>
              <option value="ZAR">ZAR - South African Rand</option>
              <option value="NGN">NGN - Nigerian Naira</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Timezone
            </label>
            <select
              name="timezone"
              value={settings.timezone}
              onChange={handleChange}
              className="input-field"
            >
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
      <CollapsibleSection title="Security Settings" icon={Shield}>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Minimum Password Length
            </label>
            <input
              type="number"
              name="minPasswordLength"
              value={settings.minPasswordLength}
              onChange={handleChange}
              min={6}
              max={32}
              className="input-field"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Session Timeout (minutes)
            </label>
            <input
              type="number"
              name="sessionTimeout"
              value={settings.sessionTimeout}
              onChange={handleChange}
              min={5}
              max={480}
              className="input-field"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
            Max Login Attempts
          </label>
          <input
            type="number"
            name="maxLoginAttempts"
            value={settings.maxLoginAttempts}
            onChange={handleChange}
            min={3}
            max={20}
            className="input-field w-1/2"
          />
        </div>

        <p className="text-sm font-medium text-secondary-700 dark:text-gray-300">
          Password Complexity
        </p>
        {[
          { name: 'requireUppercase', label: 'Require Uppercase Letters', desc: 'At least one uppercase character' },
          { name: 'requireNumbers', label: 'Require Numbers', desc: 'At least one numeric character' },
          { name: 'requireSpecialChars', label: 'Require Special Characters', desc: 'At least one special character (!@#$%...)' },
        ].map((item) => (
          <label
            key={item.name}
            className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
          >
            <input
              type="checkbox"
              name={item.name}
              checked={settings[item.name as keyof SystemSettings] as boolean}
              onChange={handleChange}
              className="w-4 h-4 rounded border-gray-300 text-primary-700"
            />
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">{item.label}</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{item.desc}</p>
            </div>
          </label>
        ))}

        <label className="flex items-center gap-3 p-4 border border-yellow-200 dark:border-yellow-700 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg hover:bg-yellow-100 dark:hover:bg-yellow-900/30 transition-all cursor-pointer">
          <input
            type="checkbox"
            name="enforce2FA"
            checked={settings.enforce2FA}
            onChange={handleChange}
            className="w-4 h-4 rounded border-gray-300 text-primary-700"
          />
          <div>
            <p className="font-semibold text-secondary-900 dark:text-white">Enforce 2FA for All Users</p>
            <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
              Require two-factor authentication for all user accounts
            </p>
          </div>
        </label>
      </CollapsibleSection>

      {/* Payment Settings */}
      <CollapsibleSection title="Payment Settings" icon={CreditCard}>
        <p className="text-sm font-medium text-secondary-700 dark:text-gray-300">
          Active Payment Gateways
        </p>
        {[
          { name: 'mpesaEnabled', label: 'M-Pesa', desc: 'Mobile money payments via Safaricom M-Pesa' },
          { name: 'cardEnabled', label: 'Credit/Debit Card', desc: 'Visa, Mastercard, and AMEX payments' },
          { name: 'paypalEnabled', label: 'PayPal', desc: 'PayPal and PayPal Credit payments' },
          { name: 'bankEnabled', label: 'Bank Transfer', desc: 'Direct bank transfers and EFT' },
        ].map((gw) => (
          <label
            key={gw.name}
            className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
          >
            <input
              type="checkbox"
              name={gw.name}
              checked={settings[gw.name as keyof SystemSettings] as boolean}
              onChange={handleChange}
              className="w-4 h-4 rounded border-gray-300 text-primary-700"
            />
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">{gw.label}</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{gw.desc}</p>
            </div>
          </label>
        ))}

        <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
          <p className="text-sm font-medium text-secondary-700 dark:text-gray-300 mb-4">
            Processing Fees
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Fee Percentage (%)
              </label>
              <input
                type="number"
                name="processingFeePercent"
                value={settings.processingFeePercent}
                onChange={handleChange}
                step={0.1}
                min={0}
                max={10}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Fixed Fee (USD)
              </label>
              <input
                type="number"
                name="processingFeeFixed"
                value={settings.processingFeeFixed}
                onChange={handleChange}
                step={0.01}
                min={0}
                className="input-field"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
          <p className="text-sm font-medium text-secondary-700 dark:text-gray-300 mb-4">
            Transaction Limits
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Minimum Transaction Amount
              </label>
              <input
                type="number"
                name="minTransactionAmount"
                value={settings.minTransactionAmount}
                onChange={handleChange}
                min={0}
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Maximum Transaction Amount
              </label>
              <input
                type="number"
                name="maxTransactionAmount"
                value={settings.maxTransactionAmount}
                onChange={handleChange}
                min={1}
                className="input-field"
              />
            </div>
          </div>
        </div>
      </CollapsibleSection>

      {/* Notification Settings */}
      <CollapsibleSection title="Notification Settings" icon={Bell}>
        <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
          <input
            type="checkbox"
            name="emailTemplatesEnabled"
            checked={settings.emailTemplatesEnabled}
            onChange={handleChange}
            className="w-4 h-4 rounded border-gray-300 text-primary-700"
          />
          <div>
            <p className="font-semibold text-secondary-900 dark:text-white">Email Templates</p>
            <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
              Enable customizable email templates for transactional emails
            </p>
          </div>
        </label>

        <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
          <p className="text-sm font-medium text-secondary-700 dark:text-gray-300 mb-4">
            SMS Gateway Configuration
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                SMS Gateway
              </label>
              <select
                name="smsGateway"
                value={settings.smsGateway}
                onChange={handleChange}
                className="input-field"
              >
                <option value="africastalking">Africa&apos;s Talking</option>
                <option value="twilio">Twilio</option>
                <option value="vonage">Vonage</option>
                <option value="none">Disabled</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                API Key
              </label>
              <input
                type="password"
                name="smsApiKey"
                value={settings.smsApiKey}
                onChange={handleChange}
                placeholder="Enter API key..."
                className="input-field"
              />
            </div>
          </div>
        </div>

        <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
          <input
            type="checkbox"
            name="pushNotificationsEnabled"
            checked={settings.pushNotificationsEnabled}
            onChange={handleChange}
            className="w-4 h-4 rounded border-gray-300 text-primary-700"
          />
          <div>
            <p className="font-semibold text-secondary-900 dark:text-white">Push Notifications</p>
            <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
              Enable push notifications for mobile and web clients
            </p>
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
          <label
            key={feature.name}
            className="flex items-center justify-between p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
          >
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white">{feature.label}</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{feature.desc}</p>
            </div>
            <div className="relative">
              <input
                type="checkbox"
                name={feature.name}
                checked={settings[feature.name as keyof SystemSettings] as boolean}
                onChange={handleChange}
                className="sr-only"
              />
              <div
                className={`w-11 h-6 rounded-full transition-colors ${
                  settings[feature.name as keyof SystemSettings]
                    ? 'bg-primary-700'
                    : 'bg-gray-300 dark:bg-secondary-600'
                }`}
              >
                <div
                  className={`w-5 h-5 bg-white rounded-full shadow transform transition-transform mt-0.5 ${
                    settings[feature.name as keyof SystemSettings]
                      ? 'translate-x-[22px]'
                      : 'translate-x-0.5'
                  }`}
                />
              </div>
            </div>
          </label>
        ))}
      </CollapsibleSection>

      {/* Maintenance Mode */}
      <CollapsibleSection title="Maintenance Mode" icon={AlertTriangle}>
        <label className="flex items-center gap-3 p-4 border border-red-200 dark:border-red-700 bg-red-50 dark:bg-red-900/20 rounded-lg hover:bg-red-100 dark:hover:bg-red-900/30 transition-all cursor-pointer">
          <input
            type="checkbox"
            name="maintenanceMode"
            checked={settings.maintenanceMode}
            onChange={handleChange}
            className="w-4 h-4 rounded border-gray-300 text-red-600"
          />
          <div>
            <p className="font-semibold text-secondary-900 dark:text-white">Enable Maintenance Mode</p>
            <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
              Take the platform offline for maintenance. Only admins can access.
            </p>
          </div>
        </label>

        {settings.maintenanceMode && (
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Maintenance Message
            </label>
            <textarea
              name="maintenanceMessage"
              value={settings.maintenanceMessage}
              onChange={handleChange}
              rows={3}
              className="input-field"
              placeholder="Message displayed to users during maintenance..."
            />
          </div>
        )}
      </CollapsibleSection>

      {/* Save Button */}
      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={saveMutation.isPending}
          className="btn-primary flex items-center gap-2"
        >
          {saveMutation.isPending ? (
            <Loader2 size={18} className="animate-spin" />
          ) : (
            <Save size={18} />
          )}
          {saveMutation.isPending ? 'Saving...' : 'Save All Settings'}
        </button>
        <button
          onClick={() => {
            if (data?.data) {
              setSettings({ ...defaultSettings, ...data.data })
            } else {
              setSettings(defaultSettings)
            }
          }}
          className="btn-secondary"
        >
          Reset
        </button>
      </div>

      {saveMutation.isSuccess && (
        <p className="text-green-600 text-sm">All settings saved successfully.</p>
      )}
      {saveMutation.isError && (
        <p className="text-red-600 text-sm">
          Failed to save settings: {(saveMutation.error as Error).message}
        </p>
      )}

      {/* Confirmation Modal */}
      {showConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-secondary-800 rounded-xl p-6 max-w-md w-full mx-4 shadow-xl">
            <div className="flex items-center gap-3 mb-4">
              <Settings size={24} className="text-primary-700" />
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
                Confirm Settings Update
              </h3>
            </div>
            <p className="text-secondary-600 dark:text-gray-400 text-sm mb-6">
              Are you sure you want to save these settings? Changes will take effect immediately
              across the platform.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => setShowConfirm(false)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button
                onClick={confirmSave}
                disabled={saveMutation.isPending}
                className="btn-primary flex items-center gap-2"
              >
                {saveMutation.isPending ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <Save size={16} />
                )}
                Confirm & Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
