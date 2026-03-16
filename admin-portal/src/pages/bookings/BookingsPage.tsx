import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Calendar, Filter, Download } from 'lucide-react'

const mockBookings = [
  {
    id: 'BK001',
    user: 'John Smith',
    destination: 'Paris, France',
    type: 'Hotel',
    status: 'confirmed',
    checkIn: '2024-04-15',
    checkOut: '2024-04-22',
    amount: '$2,450',
    nights: 7,
  },
  {
    id: 'BK002',
    user: 'Sarah Johnson',
    destination: 'Tokyo, Japan',
    type: 'Flight + Hotel',
    status: 'pending',
    checkIn: '2024-05-10',
    checkOut: '2024-05-24',
    amount: '$3,200',
    nights: 14,
  },
  {
    id: 'BK003',
    user: 'Michael Chen',
    destination: 'Barcelona, Spain',
    type: 'Hotel',
    status: 'confirmed',
    checkIn: '2024-04-01',
    checkOut: '2024-04-08',
    amount: '$1,850',
    nights: 7,
  },
  {
    id: 'BK004',
    user: 'Emily Davis',
    destination: 'New York, USA',
    type: 'Flight',
    status: 'cancelled',
    checkIn: '2024-03-20',
    checkOut: '2024-03-25',
    amount: '$1,200',
    nights: 5,
  },
  {
    id: 'BK005',
    user: 'David Wilson',
    destination: 'Dubai, UAE',
    type: 'Hotel + Car',
    status: 'confirmed',
    checkIn: '2024-04-25',
    checkOut: '2024-05-05',
    amount: '$4,100',
    nights: 10,
  },
]

export default function BookingsPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [dateRange, setDateRange] = useState({ start: '', end: '' })
  const navigate = useNavigate()

  const filteredBookings = mockBookings.filter((booking) => {
    const matchesSearch =
      booking.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      booking.user.toLowerCase().includes(searchTerm.toLowerCase()) ||
      booking.destination.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || booking.status === statusFilter
    const matchesType = typeFilter === 'all' || booking.type === typeFilter

    return matchesSearch && matchesStatus && matchesType
  })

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
              Search by Reference, User, or Destination
            </label>
            <div className="relative">
              <Search size={18} className="absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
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
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">All Status</option>
              <option value="confirmed">Confirmed</option>
              <option value="pending">Pending</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Booking Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">All Types</option>
              <option value="Hotel">Hotel</option>
              <option value="Flight">Flight</option>
              <option value="Hotel + Car">Package</option>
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
            {mockBookings.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Confirmed</p>
          <p className="text-3xl font-bold text-green-600">
            {mockBookings.filter((b) => b.status === 'confirmed').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Pending</p>
          <p className="text-3xl font-bold text-amber-600">
            {mockBookings.filter((b) => b.status === 'pending').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Revenue</p>
          <p className="text-3xl font-bold text-primary-700">$12,800</p>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Reference
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Destination
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Type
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
              {filteredBookings.map((booking) => (
                <tr
                  key={booking.id}
                  className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
                  onClick={() => navigate(`/bookings/${booking.id}`)}
                >
                  <td className="px-6 py-4">
                    <span className="font-semibold text-secondary-900 dark:text-white text-sm">
                      {booking.id}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                      {booking.user}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-secondary-700 dark:text-gray-300 text-sm">
                      {booking.destination}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-secondary-700 dark:text-gray-300">
                      {booking.type}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-secondary-600 dark:text-gray-400">
                      {booking.checkIn} - {booking.checkOut}
                      <br />
                      <span className="text-xs text-secondary-500">{booking.nights} nights</span>
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="font-semibold text-secondary-900 dark:text-white">
                      {booking.amount}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`badge text-xs ${
                        booking.status === 'confirmed'
                          ? 'badge-success'
                          : booking.status === 'pending'
                            ? 'badge-warning'
                            : 'badge-danger'
                      }`}
                    >
                      {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
