import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Mail, Calendar, Shield, Loader2 } from 'lucide-react'
import { usersApi, bookingsApi } from '../../services/api'

const tabs = ['Overview', 'Bookings', 'Savings', 'Wallet', 'Activity']

export default function UserDetailPage() {
  const { id } = useParams()
  const [activeTab, setActiveTab] = useState('Overview')
  const queryClient = useQueryClient()

  const {
    data: userData,
    isLoading: userLoading,
    isError: userError,
  } = useQuery({
    queryKey: ['user', id],
    queryFn: () => usersApi.get(id!),
    enabled: !!id,
  })

  const {
    data: bookingsData,
    isLoading: bookingsLoading,
  } = useQuery({
    queryKey: ['user-bookings', id],
    queryFn: () => bookingsApi.list({ user_id: id, limit: 10 }),
    enabled: !!id,
  })

  const statusMutation = useMutation({
    mutationFn: (is_active: boolean) => usersApi.changeStatus(id!, is_active),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user', id] })
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const user = userData?.data
  const bookingsResponse = bookingsData?.data
  const bookings: any[] = Array.isArray(bookingsResponse)
    ? bookingsResponse
    : bookingsResponse?.items ?? bookingsResponse?.data ?? []

  const formatRole = (role: string) =>
    role
      .split('_')
      .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')

  if (userLoading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 size={40} className="animate-spin text-primary-700" />
        <span className="ml-3 text-lg text-secondary-600 dark:text-gray-400">Loading user...</span>
      </div>
    )
  }

  if (userError || !user) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link
            to="/users"
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">User Profile</h1>
        </div>
        <div className="card">
          <p className="text-red-500">Failed to load user data. The user may not exist or the server is unavailable.</p>
        </div>
      </div>
    )
  }

  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email
  const status = user.is_active ? 'active' : 'inactive'
  const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`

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
            src={avatarUrl}
            alt={name}
            className="w-24 h-24 rounded-full border-4 border-primary-700"
          />

          <div className="flex-1">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-secondary-900 dark:text-white">
                  {name}
                </h2>
                <div className="flex items-center gap-4 mt-2 text-sm text-secondary-600 dark:text-gray-400">
                  <div className="flex items-center gap-1">
                    <Mail size={16} />
                    {user.email}
                  </div>
                  {user.role && (
                    <div className="flex items-center gap-1">
                      <Shield size={16} />
                      {formatRole(user.role)}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`badge ${
                    status === 'active' ? 'badge-success' : 'badge-info'
                  }`}
                >
                  {status.charAt(0).toUpperCase() + status.slice(1)}
                </span>
                {user.role && (
                  <span className="badge badge-info">{formatRole(user.role)}</span>
                )}
                <button
                  onClick={() => statusMutation.mutate(!user.is_active)}
                  disabled={statusMutation.isPending}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
                    user.is_active
                      ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400'
                      : 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400'
                  } disabled:opacity-50`}
                >
                  {statusMutation.isPending
                    ? 'Updating...'
                    : user.is_active
                      ? 'Deactivate'
                      : 'Activate'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6">
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  Member Since
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {user.created_at
                    ? new Date(user.created_at).toLocaleDateString()
                    : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  Role
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1">
                  {user.role ? formatRole(user.role) : '-'}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  Status
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1 capitalize">
                  {status}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">
                  User ID
                </p>
                <p className="text-sm font-semibold text-secondary-900 dark:text-white mt-1 truncate" title={user.id}>
                  {user.id}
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
                    First Name
                  </label>
                  <p className="text-secondary-900 dark:text-white">{user.first_name || '-'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                    Last Name
                  </label>
                  <p className="text-secondary-900 dark:text-white">{user.last_name || '-'}</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                    Role
                  </label>
                  <p className="text-secondary-900 dark:text-white">
                    {user.role ? formatRole(user.role) : '-'}
                  </p>
                </div>
              </div>
            </div>

            {/* Recent Bookings */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Recent Bookings
              </h3>
              {bookingsLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 size={24} className="animate-spin text-primary-700" />
                  <span className="ml-2 text-secondary-600 dark:text-gray-400">Loading bookings...</span>
                </div>
              ) : bookings.length === 0 ? (
                <p className="text-secondary-500 dark:text-gray-400 py-4">No bookings found for this user.</p>
              ) : (
                <div className="space-y-4">
                  {bookings.map((booking: any) => {
                    const bookingStatus = booking.status ?? 'unknown'
                    return (
                      <div
                        key={booking.id}
                        className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg"
                      >
                        <div className="flex items-start justify-between mb-2">
                          <h4 className="font-semibold text-secondary-900 dark:text-white">
                            {booking.destination_name ?? booking.destination ?? `Booking #${booking.id}`}
                          </h4>
                          <span
                            className={`badge text-xs ${
                              bookingStatus === 'confirmed'
                                ? 'badge-success'
                                : bookingStatus === 'cancelled'
                                  ? 'badge-danger'
                                  : 'badge-warning'
                            }`}
                          >
                            {bookingStatus.charAt(0).toUpperCase() + bookingStatus.slice(1)}
                          </span>
                        </div>
                        <div className="flex items-center gap-4 text-sm text-secondary-600 dark:text-gray-400">
                          {(booking.start_date || booking.check_in) && (
                            <div className="flex items-center gap-1">
                              <Calendar size={16} />
                              {new Date(booking.start_date ?? booking.check_in).toLocaleDateString()}
                              {(booking.end_date || booking.check_out) &&
                                ` to ${new Date(booking.end_date ?? booking.check_out).toLocaleDateString()}`}
                            </div>
                          )}
                          {(booking.total_amount != null || booking.amount != null) && (
                            <p className="font-semibold text-secondary-900 dark:text-white">
                              ${(booking.total_amount ?? booking.amount)?.toLocaleString?.() ?? booking.total_amount ?? booking.amount}
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Column */}
          <div className="space-y-6">
            {/* Account Details */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Account Details
              </h3>
              <div className="space-y-4">
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">
                    Account Status
                  </p>
                  <p className="text-2xl font-bold text-secondary-900 dark:text-white capitalize">
                    {status}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Role</p>
                  <p className="text-2xl font-bold text-secondary-900 dark:text-white">
                    {user.role ? formatRole(user.role) : '-'}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">
                    Bookings
                  </p>
                  <p className="text-2xl font-bold text-primary-700">
                    {bookings.length}
                  </p>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Actions
              </h3>
              <div className="space-y-3">
                <button
                  onClick={() => statusMutation.mutate(!user.is_active)}
                  disabled={statusMutation.isPending}
                  className={`w-full px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    user.is_active
                      ? 'bg-red-100 text-red-700 hover:bg-red-200 dark:bg-red-900/30 dark:text-red-400'
                      : 'bg-green-100 text-green-700 hover:bg-green-200 dark:bg-green-900/30 dark:text-green-400'
                  } disabled:opacity-50`}
                >
                  {statusMutation.isPending
                    ? 'Updating...'
                    : user.is_active
                      ? 'Deactivate User'
                      : 'Activate User'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'Bookings' && (
        <div className="card">
          {bookingsLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 size={24} className="animate-spin text-primary-700" />
              <span className="ml-2 text-secondary-600 dark:text-gray-400">Loading bookings...</span>
            </div>
          ) : bookings.length === 0 ? (
            <p className="text-secondary-600 dark:text-gray-400">No bookings found for this user.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Booking
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                  {bookings.map((booking: any) => {
                    const bStatus = booking.status ?? 'unknown'
                    return (
                      <tr key={booking.id} className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all">
                        <td className="px-6 py-4">
                          <p className="font-semibold text-secondary-900 dark:text-white">
                            {booking.destination_name ?? booking.destination ?? `Booking #${booking.id}`}
                          </p>
                        </td>
                        <td className="px-6 py-4">
                          <span
                            className={`badge text-xs ${
                              bStatus === 'confirmed'
                                ? 'badge-success'
                                : bStatus === 'cancelled'
                                  ? 'badge-danger'
                                  : 'badge-warning'
                            }`}
                          >
                            {bStatus.charAt(0).toUpperCase() + bStatus.slice(1)}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-secondary-600 dark:text-gray-400">
                          {(booking.start_date || booking.check_in || booking.created_at)
                            ? new Date(booking.start_date ?? booking.check_in ?? booking.created_at).toLocaleDateString()
                            : '-'}
                        </td>
                        <td className="px-6 py-4 text-sm font-medium text-secondary-900 dark:text-white">
                          {(booking.total_amount != null || booking.amount != null)
                            ? `$${(booking.total_amount ?? booking.amount)?.toLocaleString?.() ?? booking.total_amount ?? booking.amount}`
                            : '-'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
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
