import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { User, Lock, Bell, Shield, LogOut, Edit2, Check, X } from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

export function ProfilePage() {
  const { user, logout } = useAuth()
  const [activeTab, setActiveTab] = useState('info')
  const [editing, setEditing] = useState(false)
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: '+1 (555) 000-0000',
    country: 'United States',
  })

  const tierProgress = {
    bronze: { current: 0, next: 50, nextTier: 'Silver' },
    silver: { current: 50, next: 150, nextTier: 'Gold' },
    gold: { current: 150, next: 300, nextTier: 'Platinum' },
    platinum: { current: 300, next: 300, nextTier: 'Platinum' },
  }

  const currentProgress = tierProgress[user?.tier || 'bronze']

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-12"
        >
          <h1 className="text-4xl font-bold mb-2">My Profile</h1>
          <p className="text-xl text-gray-600">Manage your account settings and preferences</p>
        </motion.div>

        {/* Tier Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="bg-gradient-brand rounded-2xl text-white p-8 mb-12"
        >
          <div className="grid md:grid-cols-3 gap-8">
            <div>
              <p className="text-teal-50 mb-2">Current Tier</p>
              <p className="text-4xl font-bold capitalize">{user?.tier}</p>
              <p className="text-teal-50 text-sm mt-1">Based on travel spending</p>
            </div>
            <div>
              <p className="text-teal-50 mb-2">Tier Progress</p>
              <div className="bg-white/20 rounded-full h-3 mb-2">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${(currentProgress.current / currentProgress.next) * 100}%` }}
                  transition={{ duration: 1 }}
                  className="h-full bg-white rounded-full"
                />
              </div>
              <p className="text-sm">{currentProgress.current} / {currentProgress.next} points</p>
            </div>
            <div>
              <p className="text-teal-50 mb-2">Next Tier Benefit</p>
              <p className="text-2xl font-bold">{currentProgress.nextTier}</p>
              <p className="text-teal-50 text-sm mt-1">5% extra rewards</p>
            </div>
          </div>
        </motion.div>

        {/* Tabs */}
        <div className="flex gap-2 border-b mb-8 overflow-x-auto">
          {[
            { id: 'info', label: 'Personal Info', icon: User },
            { id: 'password', label: 'Security', icon: Lock },
            { id: 'notifications', label: 'Notifications', icon: Bell },
          ].map((tab) => {
            const Icon = tab.icon
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-6 py-3 font-semibold border-b-2 transition-colors whitespace-nowrap ${
                  activeTab === tab.id
                    ? 'border-teal-600 text-teal-600'
                    : 'border-transparent text-gray-600 hover:text-gray-800'
                }`}
              >
                <Icon className="w-5 h-5" />
                {tab.label}
              </button>
            )
          })}
        </div>

        {/* Tab Content */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3 }}
        >
          {/* Personal Info Tab */}
          {activeTab === 'info' && (
            <div className="card p-8">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-2xl font-bold">Personal Information</h2>
                <button
                  onClick={() => setEditing(!editing)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg font-semibold transition-colors ${
                    editing
                      ? 'bg-red-100 text-red-600 hover:bg-red-200'
                      : 'bg-teal-100 text-teal-600 hover:bg-teal-200'
                  }`}
                >
                  {editing ? (
                    <>
                      <X className="w-4 h-4" />
                      Cancel
                    </>
                  ) : (
                    <>
                      <Edit2 className="w-4 h-4" />
                      Edit
                    </>
                  )}
                </button>
              </div>

              <div className="space-y-6">
                <div className="flex items-center gap-6 mb-8">
                  <img
                    src={user?.avatar}
                    alt={user?.name}
                    className="w-24 h-24 rounded-full"
                  />
                  <div>
                    <h3 className="text-xl font-bold mb-2">{user?.name}</h3>
                    <p className="text-gray-600">{user?.email}</p>
                    {editing && (
                      <button className="mt-3 text-teal-600 hover:text-teal-700 font-semibold text-sm">
                        Change Avatar
                      </button>
                    )}
                  </div>
                </div>

                {editing ? (
                  <form className="space-y-6">
                    <div>
                      <label className="block text-sm font-semibold mb-2">Full Name</label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold mb-2">Email</label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold mb-2">Phone</label>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold mb-2">Country</label>
                      <input
                        type="text"
                        value={formData.country}
                        onChange={(e) => setFormData({ ...formData, country: e.target.value })}
                        className="input-field"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="btn-primary w-full flex items-center justify-center gap-2"
                    >
                      <Check className="w-5 h-5" />
                      Save Changes
                    </button>
                  </form>
                ) : (
                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Phone Number</p>
                      <p className="font-semibold">{formData.phone}</p>
                    </div>
                    <div>
                      <p className="text-sm text-gray-600 mb-1">Country</p>
                      <p className="font-semibold">{formData.country}</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Security Tab */}
          {activeTab === 'password' && (
            <div className="space-y-6">
              <div className="card p-8">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                  <Lock className="w-6 h-6 text-teal-600" />
                  Change Password
                </h2>
                <form className="space-y-4">
                  <div>
                    <label className="block text-sm font-semibold mb-2">Current Password</label>
                    <input type="password" className="input-field" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2">New Password</label>
                    <input type="password" className="input-field" />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold mb-2">Confirm Password</label>
                    <input type="password" className="input-field" />
                  </div>
                  <button type="button" className="btn-primary">
                    Update Password
                  </button>
                </form>
              </div>

              <div className="card p-8">
                <h2 className="text-2xl font-bold mb-6 flex items-center gap-2">
                  <Shield className="w-6 h-6 text-teal-600" />
                  Two-Factor Authentication
                </h2>
                <p className="text-gray-600 mb-4">
                  Add an extra layer of security to your account
                </p>
                <button className="btn-secondary">
                  Enable 2FA
                </button>
              </div>
            </div>
          )}

          {/* Notifications Tab */}
          {activeTab === 'notifications' && (
            <div className="card p-8">
              <h2 className="text-2xl font-bold mb-6">Notification Preferences</h2>
              <div className="space-y-4">
                {[
                  { title: 'Trip Reminders', description: 'Get notified about upcoming trips' },
                  { title: 'Savings Updates', description: 'Receive progress updates on your goals' },
                  { title: 'Special Offers', description: 'Be the first to know about deals' },
                  { title: 'Account Security', description: 'Important security notifications' },
                  { title: 'Travel Guides', description: 'New guide recommendations' },
                ].map((item, index) => (
                  <label key={index} className="flex items-center justify-between p-4 border-2 border-gray-200 rounded-lg cursor-pointer hover:border-teal-300">
                    <div>
                      <p className="font-semibold">{item.title}</p>
                      <p className="text-sm text-gray-600">{item.description}</p>
                    </div>
                    <input type="checkbox" defaultChecked className="w-5 h-5" />
                  </label>
                ))}
              </div>
            </div>
          )}
        </motion.div>

        {/* Logout Button */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mt-12 pt-8 border-t"
        >
          <button
            onClick={logout}
            className="flex items-center gap-2 px-6 py-3 text-red-600 hover:text-red-700 font-semibold"
          >
            <LogOut className="w-5 h-5" />
            Log Out
          </button>
        </motion.div>
      </div>
    </div>
  )
}
