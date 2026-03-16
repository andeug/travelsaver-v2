import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, Calendar, Download, Loader2, ChevronLeft, ChevronRight } from 'lucide-react'
import { bookingsApi } from '../../services/api'

interface Booking {
  id: string
  user_id: string
  destination_id: string
  booking_type: string
  status: 'pending' | 'confirmed' | 'cancelled' | 'completed'
  total_amount: number
  currency: string
  check_in_date: string
  check_out_date: string
  created_at: string
  num_guests: number
}

export default function BookingsPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [dateRange, setDateRange] = useState({ start: '', end: '' })
  const [page, setPage] = useState(1)
  const navigate = useNavigate()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['bookings', statusFilter, typeFilter, searchTerm, page],
    queryFn: () =>
      bookingsApi.list({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        booking_type: typeFilter !== 'all' ? typeFilter : undefined,
        limit: 10,
        skip: (page - 1) * 10,
      }),
  })

  const bookings: Booking[] = Array.isArray(data?.data)
    ? data.data
    : Array.isArray(data?.data?.items)
      ? data.data.items
      : []

  const totalCount: number = data?.data?.total ?? bookings.length

  // Client-side search filter (API may not support text search)
  const filteredBookings = bookings.filter((booking) => {
    if (!searchTerm) return true
    const term = searchTerm.toLowerCase()
    return (
      booking.id?.toLowerCase().includes(term) ||
      booking.booking_type?.toLowerCase().includes(term) ||
      booking.destination_id?.toLowerCase().includes(term)
    )
  })

  // Compute stats from current page data
  const totalBookings = totalCount
  const confirmedCount = bookings.filter((b) => b.status === 'confirmed').length
  const pendingCount = bookings.filter((b) => b.status === 'pending').length
  const totalRevenue = bookings.reduce((sum, b) => sum + (b.total_amount || 0), 0)

  const totalPages = Math.max(1, Math.ceil(totalCount / 10))

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 'badge-success'
      case 'pending':
        return 'badge-warning'
      case 'cancelled':
        return 'badge-danger'
      case 'completed':
        return 'badge-success'
      default:
        return 'badge-info'
    }
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleDateString('en-KE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  const calculateNights = (checkIn: string, checkOut: string) => {
    if (!checkIn || !checkOut) return 0
    const start = new Date(checkIn)
    const end = new Date(checkOut)
    const diff = end.getTime() - start.getTime()
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Bookings</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage all user bookings across the platform
          </p>
        </div>
        <button className="btn-primary flex items-center gap-2">
          <Download size={18} />
          Export Report
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Search by Booking ID or Type
            </label>
            <div className="relative">
              <Search size={18} className="absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setPage(1)
                }}
                className="input-field pl-10"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              className="input-field"
            >
              <option value="all">All Status</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Booking Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value)
                setPage(1)
              }}
              className="input-field"
            >
              <option value="all">All Types</option>
              <option value="hotel">Hotel</option>
              <option value="flight">Flight</option>
              <option value="package">Package</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Date Range
            </label>
            <div className="relative">
              <Calendar size={18} className="absolute left-3 top-3 text-gray-400" />
              <input
                type="date"
                className="input-field pl-10"
                value={dateRange.start}
                onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Bookings</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {isLoading ? '-' : totalBookings}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Confirmed</p>
          <p className="text-3xl font-bold text-green-600">
            {isLoading ? '-' : confirmedCount}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Pending</p>
          <p className="text-3xl font-bold text-amber-600">
            {isLoading ? '-' : pendingCount}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Revenue</p>
          <p className="text-3xl font-bold text-primary-700">
            {isLoading ? '-' : `KES ${totalRevenue.toLocaleString()}`}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={32} className="animate-spin text-primary-700" />
            <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading bookings...</span>
          </div>
        ) : isError ? (
          <div className="flex items-center justify-center py-16">
            <p className="text-red-500">Failed to load bookings. Please try again.</p>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="flex items-center justify-center py-16">
            <p className="text-secondary-500 dark:text-gray-400">No bookings found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Booking ID
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Guests
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Dates
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {filteredBookings.map((booking) => {
                  const nights = calculateNights(booking.check_in_date, booking.check_out_date)
                  return (
                    <tr
                      key={booking.id}
                      className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
                      onClick={() => navigate(`/bookings/${booking.id}`)}
                    >
                      <td className="px-6 py-4">
                        <span className="font-semibold text-primary-700 dark:text-primary-400 text-sm font-mono">
                          {booking.id?.slice(0, 8)}...
                        </span>
                        <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                          {formatDate(booking.created_at)}
                        </p>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm font-medium text-secondary-700 dark:text-gray-300 capitalize">
                          {booking.booking_type || '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-secondary-700 dark:text-gray-300">
                          {booking.num_guests || '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="text-sm text-secondary-600 dark:text-gray-400">
                          {formatDate(booking.check_in_date)} - {formatDate(booking.check_out_date)}
                          {nights > 0 && (
                            <>
                              <br />
                              <span className="text-xs text-secondary-500">{nights} nights</span>
                            </>
                          )}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-semibold text-secondary-900 dark:text-white">
                          KES {booking.total_amount?.toLocaleString() ?? '0'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`badge text-xs ${getStatusBadge(booking.status)}`}
                        >
                          {booking.status
                            ? booking.status.charAt(0).toUpperCase() + booking.status.slice(1)
                            : '-'}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!isLoading && !isError && totalPages > 1 && (
          <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 dark:border-secondary-700">
            <p className="text-sm text-secondary-600 dark:text-gray-400">
              Page {page} of {totalPages} ({totalCount} total bookings)
            </p>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
