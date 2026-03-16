import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Mail, Phone, MapPin, Calendar } from 'lucide-react'

const mockUserData = {
  id: '1',
  name: 'John Smith',
  email: 'john.smith@example.com',
  phone: '+1 (555) 123-4567',
  avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=1',
  status: 'active',
  tier: 'premium',
  joinDate: '2023-01-15',
  lastLogin: '2024-03-10 14:32:00',
  profileCompletion: 85,
  bio: 'Passionate traveler and adventure seeker',
  location: 'San Francisco, CA, USA',
  preferences: {
    emailNotifications: true,
    pushNotifications: true,
    marketing: true,
  },
  stats: {
    totalBookings: 12,
    upcomingBookings: 2,
    totalSpent: '$2,450',
    averageSpent: '$204.17',
    savingsGoals: 3,
    savingsBalance: '$1,240',
  },
  recentBookings: [
    {
      id: 'BK001',
      destination: 'Paris, France',
      startDate: '2024-04-15',
      endDate: '2024-04-22',
      amount: '$1,850',
      status: 'confirmed',
    },
    {
      id: 'BK002',
      destination: 'Tokyo, Japan',
      startDate: '2024-05-10',
      endDate: '2024-05-24',
      amount: '$3,200',
      status: 'pending',
    },
  ],
}

const tabs = ['Overview', 'Bookings', 'Savings', 'Wallet', 'Activity']

export default function UserDetailPage() {
  const { id } = useParams()
  const [activeTab, setActiveTab] = useState('Overview')
  const user = mockUserData

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/users"
          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
        >
          <ArrowLeft size={20} />
        </Link>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">User Profile</h1>
      </div>

      {/* Profile Header */}
      <div className="card">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
          <img
            src={user.avatar}
            alt={user.name}
            className="w-24 h-24 rounded-full border-4 border-primary-700"
          />

          <div className="flex-1">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-secondary-900 dark:text-white">
                  {user.name}
                </h2>
                <div className="flex items-center gap-4 mt-2 text-sm text-secondary-600 dark:text-gray-400">
                  <div className="flex items-center gap-1">
                    <Mail size={16} />
                    {user.email}
                  </div>
                  <div className="flex items-center gap-1">
                    <Phone size={16} />
                    {user.phone}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`badge ${
                    user.status === 'active'
                      ? 'badge-success'
                      : user.status === 'inactive'
                        ? 'badge-info'
                        : 'badge-danger'
                  }`}
                >
                  {user.status.charAt(0).toUpperCase() + user.status.slice(1)}
                </span>
                <span className="badge badge-info capitalize">{user.tier}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  Member Since
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {user.joinDate}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  Last Login
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {user.lastLogin}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  Bookings
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {user.stats.totalBookings}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  Total Spent
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {user.stats.totalSpent}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 dark:border-secondary-700">
        <div className="flex gap-8">
          {tabs.map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`px-1 py-4 font-medium text-sm transition-all border-b-2 ${
                activeTab === tab
                  ? 'border-primary-700 text-primary-700'
                  : 'border-transparent text-secondary-600 dark:text-gray-400 hover:text-secondary-900 dark:hover:text-gray-300'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'Overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-2 space-y-6">
            {/* Contact Information */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Contact Information
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                    Email
                  </label>
                  <p className="text-secondary-900 dark:text-white">{user.email}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                    Phone
                  </label>
                  <p className="text-secondary-900 dark:text-white">{user.phone}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                    Location
                  </label>
                  <div className="flex items-center gap-2 text-secondary-900 dark:text-white">
                    <MapPin size={16} />
                    {user.location}
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Bookings */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Recent Bookings
              </h3>
              <div className="space-y-4">
                {user.recentBookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h4 className="font-semibold text-secondary-900 dark:text-white">
                        {booking.destination}
                      </h4>
                      <span
                        className={`badge text-xs ${
                          booking.status === 'confirmed'
                            ? 'badge-success'
                            : 'badge-warning'
                        }`}
                      >
                        {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-sm text-secondary-600 dark:text-gray-400">
                      <div className="flex items-center gap-1">
                        <Calendar size={16} />
                        {booking.startDate} to {booking.endDate}
                      </div>
                      <p className="font-semibold text-secondary-900 dark:text-white">
                        {booking.amount}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {/* Stats */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Statistics
              </h3>
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">
                    Upcoming Bookings
                  </p>
                  <p className="text-2xl font-bold text-secondary-900 dark:text-white">
                    {user.stats.upcomingBookings}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Average Spent</p>
                  <p className="text-2xl font-bold text-secondary-900 dark:text-white">
                    {user.stats.averageSpent}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">
                    Savings Balance
                  </p>
                  <p className="text-2xl font-bold text-primary-700">
                    {user.stats.savingsBalance}
                  </p>
                </div>
              </div>
            </div>

            {/* Preferences */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Preferences
              </h3>
              <div className="space-y-3">
                {Object.entries(user.preferences).map(([key, value]) => (
                  <label key={key} className="flex items-center gap-3">
                    <input
                      type="checkbox"
                      checked={value}
                      readOnly
                      className="w-4 h-4 rounded border-gray-300 text-primary-700"
                    />
                    <span className="text-sm text-secondary-700 dark:text-gray-300 capitalize">
                      {key.replace(/([A-Z])/g, ' $1').trim()}
                    </span>
                  </label>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'Bookings' && (
        <div className="card">
          <p className="text-secondary-600 dark:text-gray-400">Bookings tab content</p>
        </div>
      )}

      {activeTab === 'Savings' && (
        <div className="card">
          <p className="text-secondary-600 dark:text-gray-400">Savings tab content</p>
        </div>
      )}

      {activeTab === 'Wallet' && (
        <div className="card">
          <p className="text-secondary-600 dark:text-gray-400">Wallet tab content</p>
        </div>
      )}

      {activeTab === 'Activity' && (
        <div className="card">
          <p className="text-secondary-600 dark:text-gray-400">Activity tab content</p>
        </div>
      )}
    </div>
  )
}
