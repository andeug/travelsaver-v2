import React from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Calendar,
  Users,
  CreditCard,
  Loader2,
  CheckCircle,
  XCircle,
  Clock,
  Hash,
  Plane,
} from 'lucide-react'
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

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const queryClient = useQueryClient()

  const {
    data,
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => bookingsApi.get(id!),
    enabled: !!id,
  })

  const booking: Booking | null = data?.data ?? null

  const confirmMutation = useMutation({
    mutationFn: () => bookingsApi.confirm(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['booking', id] })
      queryClient.invalidateQueries({ queryKey: ['bookings'] })
    },
  })

  const cancelMutation = useMutation({
    mutationFn: () => bookingsApi.cancel(id!),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['booking', id] })
      queryClient.invalidateQueries({ queryKey: ['bookings'] })
    },
  })

  const getStatusColor = (status: string) => {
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

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <CheckCircle size={20} className="text-green-600" />
      case 'pending':
        return <Clock size={20} className="text-amber-600" />
      case 'cancelled':
        return <XCircle size={20} className="text-red-600" />
      case 'completed':
        return <CheckCircle size={20} className="text-green-600" />
      default:
        return <Clock size={20} className="text-gray-500" />
    }
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleDateString('en-KE', {
      weekday: 'short',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  const formatDateTime = (dateStr: string) => {
    if (!dateStr) return '-'
    return new Date(dateStr).toLocaleString('en-KE', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const calculateNights = (checkIn: string, checkOut: string) => {
    if (!checkIn || !checkOut) return 0
    const start = new Date(checkIn)
    const end = new Date(checkOut)
    const diff = end.getTime() - start.getTime()
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={40} className="animate-spin text-primary-700" />
        <span className="ml-3 text-lg text-secondary-600 dark:text-gray-400">
          Loading booking details...
        </span>
      </div>
    )
  }

  if (isError || !booking) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link
            to="/bookings"
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Booking Not Found
          </h1>
        </div>
        <div className="card">
          <p className="text-red-500 text-center py-8">
            Failed to load booking details. The booking may not exist or there was a network error.
          </p>
          <div className="flex justify-center">
            <Link to="/bookings" className="btn-primary">
              Back to Bookings
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const nights = calculateNights(booking.check_in_date, booking.check_out_date)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link
            to="/bookings"
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
              Booking Details
            </h1>
            <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1 font-mono">
              {booking.id}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {getStatusIcon(booking.status)}
          <span className={`badge text-lg px-4 py-2 ${getStatusColor(booking.status)}`}>
            {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Booking Overview */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Booking Overview
            </h3>
            <div className="grid grid-cols-2 gap-6">
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Booking Type</p>
                <div className="flex items-center gap-2">
                  <Plane size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white capitalize">
                    {booking.booking_type || '-'}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Guests</p>
                <div className="flex items-center gap-2">
                  <Users size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {booking.num_guests || '-'} guest{booking.num_guests !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Check-in</p>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {formatDate(booking.check_in_date)}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Check-out</p>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {formatDate(booking.check_out_date)}
                  </p>
                </div>
              </div>
              {nights > 0 && (
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Duration</p>
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {nights} night{nights !== 1 ? 's' : ''}
                  </p>
                </div>
              )}
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Created</p>
                <p className="font-semibold text-secondary-900 dark:text-white">
                  {formatDateTime(booking.created_at)}
                </p>
              </div>
            </div>
          </div>

          {/* Reference IDs */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Reference Information
            </h3>
            <div className="space-y-4">
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Booking ID</p>
                <div className="flex items-center gap-2">
                  <Hash size={16} className="text-primary-700" />
                  <p className="font-mono text-sm text-secondary-900 dark:text-white">
                    {booking.id}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">User ID</p>
                <p className="font-mono text-sm text-secondary-700 dark:text-gray-300">
                  {booking.user_id}
                </p>
              </div>
              {booking.destination_id && (
                <div>
                  <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">
                    Destination ID
                  </p>
                  <p className="font-mono text-sm text-secondary-700 dark:text-gray-300">
                    {booking.destination_id}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Payment Summary */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Payment Summary
            </h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Currency
                </p>
                <p className="font-semibold text-secondary-900 dark:text-white mt-1">
                  {booking.currency || 'KES'}
                </p>
              </div>
              <div className="pt-3 border-t border-gray-200 dark:border-secondary-700">
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Total Amount
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <CreditCard size={16} className="text-primary-700" />
                  <p className="text-2xl font-bold text-primary-700">
                    KES {booking.total_amount?.toLocaleString() ?? '0'}
                  </p>
                </div>
              </div>
              {nights > 0 && booking.total_amount > 0 && (
                <div>
                  <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                    Per Night
                  </p>
                  <p className="font-semibold text-secondary-900 dark:text-white mt-1">
                    KES {Math.round(booking.total_amount / nights).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Status Card */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Current Status
            </h3>
            <div className="flex items-center gap-3 mb-4">
              {getStatusIcon(booking.status)}
              <span className={`badge text-sm px-3 py-1 ${getStatusColor(booking.status)}`}>
                {booking.status.charAt(0).toUpperCase() + booking.status.slice(1)}
              </span>
            </div>
            <p className="text-sm text-secondary-600 dark:text-gray-400">
              {booking.status === 'pending' &&
                'This booking is awaiting confirmation. Use the buttons below to confirm or cancel.'}
              {booking.status === 'confirmed' &&
                'This booking has been confirmed. You can cancel it if needed.'}
              {booking.status === 'cancelled' && 'This booking has been cancelled.'}
              {booking.status === 'completed' && 'This booking has been completed.'}
            </p>
          </div>

          {/* Actions */}
          <div className="space-y-2">
            {(booking.status === 'pending') && (
              <button
                onClick={() => confirmMutation.mutate()}
                disabled={confirmMutation.isPending}
                className="btn-primary w-full flex items-center justify-center gap-2"
              >
                {confirmMutation.isPending ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <CheckCircle size={18} />
                )}
                {confirmMutation.isPending ? 'Confirming...' : 'Confirm Booking'}
              </button>
            )}

            {(booking.status === 'pending' || booking.status === 'confirmed') && (
              <button
                onClick={() => cancelMutation.mutate()}
                disabled={cancelMutation.isPending}
                className="btn-ghost w-full border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 flex items-center justify-center gap-2"
              >
                {cancelMutation.isPending ? (
                  <Loader2 size={18} className="animate-spin" />
                ) : (
                  <XCircle size={18} />
                )}
                {cancelMutation.isPending ? 'Cancelling...' : 'Cancel Booking'}
              </button>
            )}

            {confirmMutation.isError && (
              <p className="text-sm text-red-500 text-center mt-2">
                Failed to confirm booking. Please try again.
              </p>
            )}

            {cancelMutation.isError && (
              <p className="text-sm text-red-500 text-center mt-2">
                Failed to cancel booking. Please try again.
              </p>
            )}

            {(confirmMutation.isSuccess || cancelMutation.isSuccess) && (
              <p className="text-sm text-green-600 text-center mt-2">
                Booking status updated successfully.
              </p>
            )}

            <Link to="/bookings" className="btn-secondary w-full block text-center">
              Back to Bookings
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
