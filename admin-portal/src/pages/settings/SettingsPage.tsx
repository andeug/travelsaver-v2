import React, { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Settings, Save, Bell, Shield, Palette, Database, Loader2 } from 'lucide-react'
import { adminApi } from '../../services/api'

const defaultSettings = {
  appName: 'TravelSaver V2',
  contactEmail: 'support@travelsaver.com',
  maintenanceMode: false,
  requireEmailVerification: true,
  enableTwoFactor: true,
  enableSocialLogin: true,
  maxLoginAttempts: 5,
  sessionTimeout: 30,
  enableNotifications: true,
  emailNotifications: true,
  pushNotifications: true,
  smsNotifications: false,
  dataBackupFrequency: 'daily',
  retentionPolicy: 90,
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState('general')
  const [settings, setSettings] = useState(defaultSettings)
  const queryClient = useQueryClient()

  const { data, isLoading, error } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () => adminApi.settings(),
  })

  const saveMutation = useMutation({
    mutationFn: (data: typeof settings) => adminApi.updateSettings(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-settings'] })
    },
  })

  useEffect(() => {
    if (data?.data) {
      setSettings({ ...defaultSettings, ...data.data })
    }
  }, [data])

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value, type } = e.target
    setSettings({
      ...settings,
      [name]: type === 'checkbox' ? (e.target as HTMLInputElement).checked : value,
    })
  }

  const handleSave = () => {
    saveMutation.mutate(settings)
  }

  const tabs = [
    { id: 'general', label: 'General', icon: Settings },
    { id: 'security', label: 'Security', icon: Shield },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'appearance', label: 'Appearance', icon: Palette },
    { id: 'data', label: 'Data & Backup', icon: Database },
  ]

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
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Settings</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Manage system configuration and preferences
        </p>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-secondary-700">
        <div className="flex gap-8">
          {tabs.map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-1 py-4 font-medium text-sm transition-all border-b-2 flex items-center gap-2 ${
                  activeTab === tab.id
                    ? 'border-primary-700 text-primary-700'
                    : 'border-transparent text-secondary-600 dark:text-gray-400 hover:text-secondary-900 dark:hover:text-gray-300'
                }`}
              >
                <Icon size={18} />
                {tab.label}
              </button>
            )
          })}
        </div>
      </div>

      {/* Content */}
      {activeTab === 'general' && (
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            General Settings
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                Application Name
              </label>
              <input
                type="text"
                name="appName"
                value={settings.appName}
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
                name="contactEmail"
                value={settings.contactEmail}
                onChange={handleChange}
                className="input-field"
              />
            </div>

            <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
              <input
                type="checkbox"
                name="maintenanceMode"
                checked={settings.maintenanceMode}
                onChange={handleChange}
                className="w-4 h-4 rounded border-gray-300 text-primary-700"
              />
              <div>
                <p className="font-semibold text-secondary-900 dark:text-white">
                  Maintenance Mode
                </p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                  Restrict access while performing maintenance
                </p>
              </div>
            </label>
          </div>
        </div>
      )}

      {activeTab === 'security' && (
        <div className="space-y-6">
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Authentication
            </h3>
            <div className="space-y-4">
              <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
                <input
                  type="checkbox"
                  name="requireEmailVerification"
                  checked={settings.requireEmailVerification}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-primary-700"
                />
                <div>
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    Require Email Verification
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                    New users must verify email
                  </p>
                </div>
              </label>

              <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
                <input
                  type="checkbox"
                  name="enableTwoFactor"
                  checked={settings.enableTwoFactor}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-primary-700"
                />
                <div>
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    Enable Two-Factor Authentication
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                    Require 2FA for admin accounts
                  </p>
                </div>
              </label>

              <label className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer">
                <input
                  type="checkbox"
                  name="enableSocialLogin"
                  checked={settings.enableSocialLogin}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-primary-700"
                />
                <div>
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    Enable Social Login
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                    Allow Google, Facebook, Apple login
                  </p>
                </div>
              </label>
            </div>
          </div>

          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Session Management
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Max Login Attempts
                </label>
                <input
                  type="number"
                  name="maxLoginAttempts"
                  value={settings.maxLoginAttempts}
                  onChange={handleChange}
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
                  className="input-field"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'notifications' && (
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Notification Preferences
          </h3>
          <div className="space-y-4">
            {[
              {
                name: 'enableNotifications',
                label: 'Enable Notifications',
                description: 'Allow in-app notifications',
              },
              {
                name: 'emailNotifications',
                label: 'Email Notifications',
                description: 'Send important updates via email',
              },
              {
                name: 'pushNotifications',
                label: 'Push Notifications',
                description: 'Send push notifications to devices',
              },
              {
                name: 'smsNotifications',
                label: 'SMS Notifications',
                description: 'Send SMS alerts for critical issues',
              },
            ].map((notif) => (
              <label
                key={notif.name}
                className="flex items-center gap-3 p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
              >
                <input
                  type="checkbox"
                  name={notif.name}
                  checked={settings[notif.name as keyof typeof settings] as boolean}
                  onChange={handleChange}
                  className="w-4 h-4 rounded border-gray-300 text-primary-700"
                />
                <div>
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {notif.label}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                    {notif.description}
                  </p>
                </div>
              </label>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'appearance' && (
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Appearance Settings
          </h3>
          <p className="text-secondary-600 dark:text-gray-400 mb-6">
            Customize the look and feel of the admin portal
          </p>
          <div className="grid grid-cols-5 gap-4">
            {[
              { name: 'Light', color: 'bg-white border-4 border-gray-300' },
              { name: 'Dark', color: 'bg-secondary-900 border-4 border-gray-600' },
              { name: 'Ocean', color: 'bg-blue-100 border-4 border-blue-500' },
              { name: 'Sunset', color: 'bg-orange-100 border-4 border-orange-500' },
              { name: 'Forest', color: 'bg-green-100 border-4 border-green-500' },
            ].map((theme) => (
              <button
                key={theme.name}
                className={`p-4 rounded-lg text-center transition-all hover:shadow-lg ${theme.color}`}
              >
                <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                  {theme.name}
                </p>
              </button>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'data' && (
        <div className="space-y-6">
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Data Management
            </h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Backup Frequency
                </label>
                <select
                  name="dataBackupFrequency"
                  value={settings.dataBackupFrequency}
                  onChange={handleChange}
                  className="input-field"
                >
                  <option value="hourly">Hourly</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
                  Data Retention (days)
                </label>
                <input
                  type="number"
                  name="retentionPolicy"
                  value={settings.retentionPolicy}
                  onChange={handleChange}
                  className="input-field"
                />
              </div>
            </div>
          </div>

          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Quick Actions
            </h3>
            <div className="space-y-2">
              <button className="btn-secondary w-full text-sm">Create Manual Backup</button>
              <button className="btn-secondary w-full text-sm">View Backup History</button>
              <button className="btn-ghost w-full border border-red-300 dark:border-red-600 text-red-600 text-sm">
                Clear Cache
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Save Button */}
      <div className="flex gap-3">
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
          {saveMutation.isPending ? 'Saving...' : 'Save Settings'}
        </button>
        <button className="btn-secondary">Cancel</button>
      </div>

      {saveMutation.isSuccess && (
        <p className="text-green-600 text-sm">Settings saved successfully.</p>
      )}
      {saveMutation.isError && (
        <p className="text-red-600 text-sm">
          Failed to save settings: {(saveMutation.error as Error).message}
        </p>
      )}
    </div>
  )
}
