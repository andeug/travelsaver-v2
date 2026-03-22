import { useState, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  MapPin, Calendar, Users, Search, ChevronDown, ChevronUp,
  Clock, CheckCircle, XCircle, AlertCircle, Loader2, X,
  Download, Share2, Phone, MessageCircle, Star, Hotel,
  CreditCard, Receipt, Plane, Shield, RefreshCw,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { bookingsApi } from '../services/api'
import { Breadcrumbs } from '../components/shared/Breadcrumbs'
import { SEOHead } from '../components/shared/SEOHead'

type TripTab = 'upcoming' | 'past' | 'cancelled'

interface Booking {
  id: string
  booking_reference?: string
  destination_id?: string
  destination_name?: string
  destination_image?: string
  destination_country?: string
  booking_type?: string
  status: string
  check_in_date?: string
  check_out_date?: string
  start_date?: string
  end_date?: string
  num_guests?: number
  total_amount?: number
  currency?: string
  payment_method?: string
  hotel_name?: string
  room_type?: string
  created_at?: string
  updated_at?: string
  cancelled_at?: string
  refund_amount?: number
  refund_status?: string
  subtotal?: number
  taxes?: number
  fees?: number
  cashback?: number
}

const statusConfig: Record<string, { color: string; bg: string; darkBg: string; icon: typeof CheckCircle; label: string }> = {
  confirmed: { color: 'text-emerald-700 dark:text-emerald-300', bg: 'bg-emerald-50', darkBg: 'dark:bg-emerald-900/30', icon: CheckCircle, label: 'Confirmed' },
  completed: { color: 'text-blue-700 dark:text-blue-300', bg: 'bg-blue-50', darkBg: 'dark:bg-blue-900/30', icon: CheckCircle, label: 'Completed' },
  pending: { color: 'text-amber-700 dark:text-amber-300', bg: 'bg-amber-50', darkBg: 'dark:bg-amber-900/30', icon: Clock, label: 'Pending' },
  cancelled: { color: 'text-red-700 dark:text-red-300', bg: 'bg-red-50', darkBg: 'dark:bg-red-900/30', icon: XCircle, label: 'Cancelled' },
  refunded: { color: 'text-purple-700 dark:text-purple-300', bg: 'bg-purple-50', darkBg: 'dark:bg-purple-900/30', icon: RefreshCw, label: 'Refunded' },
}

const defaultStatus = { color: 'text-gray-700 dark:text-gray-300', bg: 'bg-gray-50', darkBg: 'dark:bg-gray-800', icon: AlertCircle, label: 'Unknown' }

const placeholderImages = [
  'https://picsum.photos/id/207/600/400',
  'https://picsum.photos/id/206/600/400',
  'https://picsum.photos/id/79/600/400',
  'https://picsum.photos/id/141/600/400',
]

function getImage(booking: Booking, index: number): string {
  return booking.destination_image || placeholderImages[index % placeholderImages.length]
}

function getDateRange(booking: Booking): { start: string; end: string } {
  return {
    start: booking.check_in_date || booking.start_date || '',
    end: booking.check_out_date || booking.end_date || '',
  }
}

function formatDate(dateStr: string): string {
  if (!dateStr) return 'N/A'
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric',
  })
}

function getNights(start: string, end: string): number {
  if (!start || !end) return 0
  return Math.max(1, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86400000))
}

export function MyTripsPage() {
  const queryClient = useQueryClient()
  const [activeTab, setActiveTab] = useState<TripTab>('upcoming')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [cancelModalBooking, setCancelModalBooking] = useState<Booking | null>(null)
  const [shareToast, setShareToast] = useState(false)

  const { data: bookingsData, isLoading, isError, refetch } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => bookingsApi.my(),
  })

  const cancelMutation = useMutation({
    mutationFn: (id: string) => bookingsApi.cancel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] })
      setCancelModalBooking(null)
    },
  })

  const allBookings: Booking[] = useMemo(() => {
    const raw = bookingsData?.data
    if (Array.isArray(raw)) return raw
    if (raw?.bookings && Array.isArray(raw.bookings)) return raw.bookings
    if (raw?.items && Array.isArray(raw.items)) return raw.items
    return []
  }, [bookingsData])

  const now = new Date()

  const categorized = useMemo(() => {
    const upcoming: Booking[] = []
    const past: Booking[] = []
    const cancelled: Booking[] = []

    allBookings.forEach((b) => {
      if (b.status === 'cancelled' || b.status === 'refunded') {
        cancelled.push(b)
      } else {
        const endDate = b.check_out_date || b.end_date
        if (endDate && new Date(endDate) < now) {
          past.push(b)
        } else {
          upcoming.push(b)
        }
      }
    })

    return { upcoming, past, cancelled }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allBookings])

  const currentBookings = categorized[activeTab]

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return currentBookings
    const q = searchQuery.toLowerCase()
    return currentBookings.filter((b) =>
      (b.destination_name || '').toLowerCase().includes(q) ||
      (b.destination_country || '').toLowerCase().includes(q) ||
      (b.booking_reference || '').toLowerCase().includes(q) ||
      (b.hotel_name || '').toLowerCase().includes(q)
    )
  }, [currentBookings, searchQuery])

  const handleShare = async (booking: Booking) => {
    const text = `Check out my trip to ${booking.destination_name || 'an amazing destination'}! Booked with TravelSaver.`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'My Trip', text, url: window.location.href })
      } catch {
        // user cancelled
      }
    } else {
      await navigator.clipboard.writeText(text)
      setShareToast(true)
      setTimeout(() => setShareToast(false), 2500)
    }
  }

  const tabs: { key: TripTab; label: string; count: number }[] = [
    { key: 'upcoming', label: 'Upcoming', count: categorized.upcoming.length },
    { key: 'past', label: 'Past', count: categorized.past.length },
    { key: 'cancelled', label: 'Cancelled', count: categorized.cancelled.length },
  ]

  const emptyMessages: Record<TripTab, { title: string; desc: string }> = {
    upcoming: { title: 'No upcoming trips', desc: 'Start planning your next adventure! Browse destinations and book your dream trip.' },
    past: { title: 'No past trips yet', desc: 'Once you complete a trip, it will appear here with all the details.' },
    cancelled: { title: 'No cancelled bookings', desc: 'Great news -- you have not cancelled any bookings.' },
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12">
      <SEOHead title="My Trips | TravelSaver" description="View and manage your upcoming and past travel bookings." />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="animate-pulse space-y-6">
            <div className="h-10 w-48 bg-gray-200 dark:bg-gray-700 rounded" />
            <div className="h-12 bg-gray-200 dark:bg-gray-700 rounded-xl" />
            <div className="space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-48 bg-gray-200 dark:bg-gray-700 rounded-2xl" />
              ))}
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12">
        <SEOHead title="My Trips | TravelSaver" description="View and manage your upcoming and past travel bookings." />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center py-16">
            <div className="w-20 h-20 bg-red-100 dark:bg-red-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertCircle className="w-10 h-10 text-red-500 dark:text-red-400" />
            </div>
            <h3 className="text-xl font-bold mb-2 dark:text-white">Failed to load bookings</h3>
            <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto mb-6">
              We could not retrieve your bookings. Please check your connection and try again.
            </p>
            <button
              onClick={() => refetch()}
              className="btn-primary inline-flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Try Again
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-8 md:py-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <Breadcrumbs />

        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-8"
        >
          <h1 className="text-3xl md:text-4xl font-bold mb-2 dark:text-white">My Trips</h1>
          <p className="text-lg text-gray-600 dark:text-gray-300">
            View and manage all your bookings in one place
          </p>
        </motion.div>

        {/* Tabs + Search */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6"
        >
          <div className="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl p-1">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                onClick={() => { setActiveTab(tab.key); setExpandedId(null) }}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-sm transition-all ${
                  activeTab === tab.key
                    ? 'bg-white dark:bg-gray-700 text-teal-600 dark:text-teal-400 shadow-sm'
                    : 'text-gray-600 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
              >
                {tab.label}
                {tab.count > 0 && (
                  <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                    activeTab === tab.key
                      ? 'bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300'
                      : 'bg-gray-200 dark:bg-gray-600 text-gray-600 dark:text-gray-300'
                  }`}>
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search by destination, ref..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-sm text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent"
            />
          </div>
        </motion.div>

        {/* Trip Cards */}
        <AnimatePresence mode="wait">
          {filtered.length > 0 ? (
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="space-y-4"
            >
              {filtered.map((booking, idx) => {
                const isExpanded = expandedId === booking.id
                const dates = getDateRange(booking)
                const nights = getNights(dates.start, dates.end)
                const sc = statusConfig[booking.status] || defaultStatus
                const StatusIcon = sc.icon
                const image = getImage(booking, idx)

                return (
                  <motion.div
                    key={booking.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    layout
                    className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm dark:shadow-gray-900/30 border border-gray-100 dark:border-gray-700 overflow-hidden hover:shadow-md transition-shadow"
                  >
                    {/* Card Header */}
                    <div
                      className="flex flex-col md:flex-row gap-4 p-4 md:p-6 cursor-pointer"
                      onClick={() => setExpandedId(isExpanded ? null : booking.id)}
                    >
                      {/* Image */}
                      <div className="relative w-full md:w-48 h-36 md:h-32 rounded-xl overflow-hidden flex-shrink-0">
                        <img
                          src={image}
                          alt={booking.destination_name || 'Trip'}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-2 right-2">
                          <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-semibold ${sc.bg} ${sc.darkBg} ${sc.color}`}>
                            <StatusIcon className="w-3 h-3" />
                            {sc.label}
                          </span>
                        </div>
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="text-lg font-bold dark:text-white truncate">
                              {booking.destination_name || 'Trip Booking'}
                            </h3>
                            {booking.destination_country && (
                              <p className="text-sm text-gray-500 dark:text-gray-400 flex items-center gap-1 mt-0.5">
                                <MapPin className="w-3.5 h-3.5" />
                                {booking.destination_country}
                              </p>
                            )}
                          </div>
                          <motion.div
                            animate={{ rotate: isExpanded ? 180 : 0 }}
                            transition={{ duration: 0.2 }}
                            className="flex-shrink-0 mt-1"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-5 h-5 text-gray-400" />
                            ) : (
                              <ChevronDown className="w-5 h-5 text-gray-400" />
                            )}
                          </motion.div>
                        </div>

                        <div className="flex flex-wrap gap-x-6 gap-y-2 mt-3 text-sm text-gray-600 dark:text-gray-300">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-gray-400" />
                            {formatDate(dates.start)} - {formatDate(dates.end)}
                            {nights > 0 && <span className="text-gray-400">({nights} night{nights !== 1 ? 's' : ''})</span>}
                          </span>
                          {booking.num_guests && (
                            <span className="flex items-center gap-1.5">
                              <Users className="w-4 h-4 text-gray-400" />
                              {booking.num_guests} traveler{booking.num_guests > 1 ? 's' : ''}
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <span className="text-xl font-bold text-teal-600 dark:text-teal-400">
                            {booking.currency || 'KES'} {(booking.total_amount || 0).toLocaleString()}
                          </span>
                          {booking.booking_reference && (
                            <span className="text-xs font-mono text-gray-400 dark:text-gray-500">
                              Ref: {booking.booking_reference}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Expanded Detail Section */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: 'auto', opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.3 }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 md:px-6 pb-6 border-t border-gray-100 dark:border-gray-700 pt-5 space-y-6">
                            {/* Hero Image Section */}
                            <div className="relative rounded-xl overflow-hidden h-48 md:h-64">
                              <img
                                src={image}
                                alt={booking.destination_name || 'Destination'}
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                              <div className="absolute bottom-4 left-4 text-white">
                                <h2 className="text-2xl font-bold">{booking.destination_name || 'Trip'}</h2>
                                {booking.destination_country && (
                                  <p className="text-sm opacity-90 flex items-center gap-1 mt-1">
                                    <MapPin className="w-3.5 h-3.5" />
                                    {booking.destination_country}
                                  </p>
                                )}
                              </div>
                              <div className="absolute top-4 right-4">
                                <span className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold ${sc.bg} ${sc.color}`}>
                                  <StatusIcon className="w-3.5 h-3.5" />
                                  {sc.label}
                                </span>
                              </div>
                            </div>

                            {/* Booking Reference + Dates */}
                            <div className="grid md:grid-cols-2 gap-4">
                              <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4">
                                <h4 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-3 uppercase tracking-wider">Booking Details</h4>
                                <div className="space-y-2 text-sm">
                                  {booking.booking_reference && (
                                    <div className="flex justify-between">
                                      <span className="text-gray-500 dark:text-gray-400">Reference</span>
                                      <span className="font-mono font-semibold dark:text-white">{booking.booking_reference}</span>
                                    </div>
                                  )}
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Status</span>
                                    <span className={`font-semibold ${sc.color}`}>{sc.label}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Check-in</span>
                                    <span className="font-semibold dark:text-white">{formatDate(dates.start)}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Check-out</span>
                                    <span className="font-semibold dark:text-white">{formatDate(dates.end)}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Duration</span>
                                    <span className="font-semibold dark:text-white">{nights} night{nights !== 1 ? 's' : ''}</span>
                                  </div>
                                  {booking.num_guests && (
                                    <div className="flex justify-between">
                                      <span className="text-gray-500 dark:text-gray-400">Guests</span>
                                      <span className="font-semibold dark:text-white">{booking.num_guests}</span>
                                    </div>
                                  )}
                                </div>
                              </div>

                              {/* Accommodation */}
                              <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4">
                                <h4 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-3 uppercase tracking-wider flex items-center gap-2">
                                  <Hotel className="w-4 h-4" /> Accommodation
                                </h4>
                                <div className="space-y-2 text-sm">
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Hotel</span>
                                    <span className="font-semibold dark:text-white">{booking.hotel_name || 'Standard Accommodation'}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Room Type</span>
                                    <span className="font-semibold dark:text-white">{booking.room_type || 'Standard Room'}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Check-in Time</span>
                                    <span className="font-semibold dark:text-white">2:00 PM</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-gray-500 dark:text-gray-400">Check-out Time</span>
                                    <span className="font-semibold dark:text-white">11:00 AM</span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            {/* Payment Breakdown */}
                            <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4">
                              <h4 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-3 uppercase tracking-wider flex items-center gap-2">
                                <CreditCard className="w-4 h-4" /> Payment Breakdown
                              </h4>
                              <div className="space-y-2 text-sm">
                                <div className="flex justify-between">
                                  <span className="text-gray-500 dark:text-gray-400">Subtotal</span>
                                  <span className="font-semibold dark:text-white">
                                    {booking.currency || 'KES'} {(booking.subtotal || Math.round((booking.total_amount || 0) * 0.9)).toLocaleString()}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-500 dark:text-gray-400">Taxes</span>
                                  <span className="font-semibold dark:text-white">
                                    {booking.currency || 'KES'} {(booking.taxes || Math.round((booking.total_amount || 0) * 0.06)).toLocaleString()}
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-500 dark:text-gray-400">Service Fee</span>
                                  <span className="font-semibold dark:text-white">
                                    {booking.currency || 'KES'} {(booking.fees || Math.round((booking.total_amount || 0) * 0.04)).toLocaleString()}
                                  </span>
                                </div>
                                {(booking.cashback || 0) > 0 && (
                                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                                    <span>Cashback Earned</span>
                                    <span className="font-semibold">
                                      -{booking.currency || 'KES'} {booking.cashback?.toLocaleString()}
                                    </span>
                                  </div>
                                )}
                                <hr className="dark:border-gray-700" />
                                <div className="flex justify-between text-base font-bold">
                                  <span className="dark:text-white">Total Paid</span>
                                  <span className="text-teal-600 dark:text-teal-400">
                                    {booking.currency || 'KES'} {(booking.total_amount || 0).toLocaleString()}
                                  </span>
                                </div>
                                {booking.payment_method && (
                                  <div className="flex justify-between text-xs text-gray-400 dark:text-gray-500">
                                    <span>Payment Method</span>
                                    <span className="capitalize">{booking.payment_method}</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Cancelled Refund Info */}
                            {booking.status === 'cancelled' && (
                              <div className="bg-red-50 dark:bg-red-900/20 rounded-xl p-4 border border-red-100 dark:border-red-800">
                                <h4 className="text-sm font-semibold text-red-700 dark:text-red-300 mb-2 flex items-center gap-2">
                                  <XCircle className="w-4 h-4" /> Cancellation Details
                                </h4>
                                <div className="space-y-2 text-sm">
                                  {booking.cancelled_at && (
                                    <div className="flex justify-between">
                                      <span className="text-red-600/70 dark:text-red-400/70">Cancelled On</span>
                                      <span className="font-semibold text-red-700 dark:text-red-300">{formatDate(booking.cancelled_at)}</span>
                                    </div>
                                  )}
                                  <div className="flex justify-between">
                                    <span className="text-red-600/70 dark:text-red-400/70">Refund Amount</span>
                                    <span className="font-semibold text-red-700 dark:text-red-300">
                                      {booking.currency || 'KES'} {(booking.refund_amount || Math.round((booking.total_amount || 0) * 0.8)).toLocaleString()}
                                    </span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-red-600/70 dark:text-red-400/70">Refund Status</span>
                                    <span className="font-semibold text-red-700 dark:text-red-300 capitalize">
                                      {booking.refund_status || 'Processing'}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            )}

                            {/* Booking Timeline */}
                            <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4">
                              <h4 className="text-sm font-semibold text-gray-500 dark:text-gray-400 mb-4 uppercase tracking-wider flex items-center gap-2">
                                <Clock className="w-4 h-4" /> Booking Timeline
                              </h4>
                              <div className="space-y-0">
                                {[
                                  {
                                    label: 'Booking Created',
                                    date: booking.created_at,
                                    done: true,
                                    icon: Receipt,
                                  },
                                  {
                                    label: 'Payment Received',
                                    date: booking.created_at,
                                    done: booking.status !== 'pending',
                                    icon: CreditCard,
                                  },
                                  {
                                    label: 'Booking Confirmed',
                                    date: booking.status === 'confirmed' || booking.status === 'completed' ? booking.updated_at || booking.created_at : undefined,
                                    done: booking.status === 'confirmed' || booking.status === 'completed',
                                    icon: CheckCircle,
                                  },
                                  {
                                    label: booking.status === 'cancelled' ? 'Booking Cancelled' : 'Trip Completed',
                                    date: booking.status === 'completed' ? (booking.check_out_date || booking.end_date) : booking.status === 'cancelled' ? booking.cancelled_at : undefined,
                                    done: booking.status === 'completed' || booking.status === 'cancelled',
                                    icon: booking.status === 'cancelled' ? XCircle : Plane,
                                  },
                                ].map((step, stepIdx) => {
                                  const StepIcon = step.icon
                                  return (
                                    <div key={stepIdx} className="flex gap-3">
                                      <div className="flex flex-col items-center">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                                          step.done
                                            ? booking.status === 'cancelled' && stepIdx === 3
                                              ? 'bg-red-100 dark:bg-red-900/30'
                                              : 'bg-teal-100 dark:bg-teal-900/30'
                                            : 'bg-gray-200 dark:bg-gray-700'
                                        }`}>
                                          <StepIcon className={`w-4 h-4 ${
                                            step.done
                                              ? booking.status === 'cancelled' && stepIdx === 3
                                                ? 'text-red-600 dark:text-red-400'
                                                : 'text-teal-600 dark:text-teal-400'
                                              : 'text-gray-400 dark:text-gray-500'
                                          }`} />
                                        </div>
                                        {stepIdx < 3 && (
                                          <div className={`w-0.5 h-8 ${
                                            step.done ? 'bg-teal-300 dark:bg-teal-700' : 'bg-gray-200 dark:bg-gray-700'
                                          }`} />
                                        )}
                                      </div>
                                      <div className="pb-6">
                                        <p className={`text-sm font-semibold ${step.done ? 'dark:text-white' : 'text-gray-400 dark:text-gray-500'}`}>
                                          {step.label}
                                        </p>
                                        {step.date && step.done && (
                                          <p className="text-xs text-gray-400 dark:text-gray-500 mt-0.5">
                                            {formatDate(step.date)}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                  )
                                })}
                              </div>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex flex-wrap gap-3">
                              {booking.status !== 'cancelled' && booking.status !== 'completed' && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); setCancelModalBooking(booking) }}
                                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border-2 border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                >
                                  <XCircle className="w-4 h-4" />
                                  Cancel Booking
                                </button>
                              )}
                              <Link
                                to="/contact"
                                onClick={(e) => e.stopPropagation()}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border-2 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                              >
                                <Phone className="w-4 h-4" />
                                Contact Support
                              </Link>
                              {booking.status === 'completed' && (
                                <Link
                                  to={booking.destination_id ? `/destinations/${booking.destination_id}` : '/destinations'}
                                  onClick={(e) => e.stopPropagation()}
                                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border-2 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors"
                                >
                                  <Star className="w-4 h-4" />
                                  Leave Review
                                </Link>
                              )}
                              <button
                                onClick={(e) => {
                                  e.stopPropagation()
                                  const itinerary = `TravelSaver Booking Itinerary\n\nDestination: ${booking.destination_name || 'N/A'}\nCountry: ${booking.destination_country || 'N/A'}\nDates: ${formatDate(dates.start)} - ${formatDate(dates.end)} (${nights} night${nights !== 1 ? 's' : ''})\nGuests: ${booking.num_guests || 1}\nBooking Ref: ${booking.booking_reference || booking.id}\nStatus: ${sc.label}\nTotal: ${booking.currency || 'KES'} ${(booking.total_amount || 0).toLocaleString()}\n`
                                  const blob = new Blob([itinerary], { type: 'text/plain' })
                                  const url = URL.createObjectURL(blob)
                                  const a = document.createElement('a')
                                  a.href = url
                                  a.download = `itinerary-${booking.booking_reference || booking.id}.txt`
                                  a.click()
                                  URL.revokeObjectURL(url)
                                }}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm border-2 border-gray-200 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                              >
                                <Download className="w-4 h-4" />
                                Download Itinerary
                              </button>
                              <button
                                onClick={(e) => { e.stopPropagation(); handleShare(booking) }}
                                className="flex items-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm bg-teal-600 text-white hover:bg-teal-700 transition-colors"
                              >
                                <Share2 className="w-4 h-4" />
                                Share Trip
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )
              })}
            </motion.div>
          ) : (
            <motion.div
              key={`empty-${activeTab}`}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="text-center py-16"
            >
              <div className="w-20 h-20 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-6">
                <Plane className="w-10 h-10 text-gray-300 dark:text-gray-600" />
              </div>
              <h3 className="text-xl font-bold mb-2 dark:text-white">{emptyMessages[activeTab].title}</h3>
              <p className="text-gray-500 dark:text-gray-400 max-w-md mx-auto mb-6">
                {emptyMessages[activeTab].desc}
              </p>
              {activeTab === 'upcoming' && (
                <Link
                  to="/destinations"
                  className="btn-primary inline-flex items-center gap-2"
                >
                  <MapPin className="w-4 h-4" />
                  Browse Destinations
                </Link>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Cancel Booking Modal */}
      <AnimatePresence>
        {cancelModalBooking && (
          <div
            className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
            onClick={() => setCancelModalBooking(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 md:p-8 max-w-md w-full"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold dark:text-white">Cancel Booking</h2>
                <button
                  onClick={() => setCancelModalBooking(null)}
                  className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg"
                >
                  <X className="w-5 h-5 dark:text-gray-300" />
                </button>
              </div>

              <div className="mb-6">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-900/30 flex items-center justify-center">
                    <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400" />
                  </div>
                  <div>
                    <p className="font-semibold dark:text-white">{cancelModalBooking.destination_name || 'Trip Booking'}</p>
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                      {formatDate(getDateRange(cancelModalBooking).start)} - {formatDate(getDateRange(cancelModalBooking).end)}
                    </p>
                  </div>
                </div>

                {/* Refund Policy Preview */}
                <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl p-4 mb-4">
                  <h4 className="text-sm font-semibold text-amber-800 dark:text-amber-300 mb-2 flex items-center gap-2">
                    <Shield className="w-4 h-4" /> Refund Policy
                  </h4>
                  <ul className="text-sm text-amber-700 dark:text-amber-400 space-y-1.5">
                    <li className="flex items-start gap-2">
                      <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <span>Cancellations 7+ days before check-in: <strong>90% refund</strong></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <span>3-6 days before: <strong>50% refund</strong></span>
                    </li>
                    <li className="flex items-start gap-2">
                      <XCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <span>Less than 3 days: <strong>No refund</strong></span>
                    </li>
                  </ul>
                </div>

                <div className="bg-gray-50 dark:bg-gray-900 rounded-xl p-4">
                  <div className="flex justify-between text-sm mb-2">
                    <span className="text-gray-500 dark:text-gray-400">Booking Total</span>
                    <span className="font-semibold dark:text-white">
                      {cancelModalBooking.currency || 'KES'} {(cancelModalBooking.total_amount || 0).toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-500 dark:text-gray-400">Estimated Refund</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      {cancelModalBooking.currency || 'KES'} {Math.round((cancelModalBooking.total_amount || 0) * 0.8).toLocaleString()}
                    </span>
                  </div>
                </div>
              </div>

              {cancelMutation.isError && (
                <div className="mb-4 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg text-red-700 dark:text-red-300 text-sm">
                  {(cancelMutation.error as Error)?.message || 'Cancellation failed. Please try again.'}
                </div>
              )}

              <div className="flex gap-3">
                <button
                  onClick={() => setCancelModalBooking(null)}
                  disabled={cancelMutation.isPending}
                  className="flex-1 px-4 py-3 rounded-xl font-semibold border-2 border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-700 dark:text-white transition-colors"
                >
                  Keep Booking
                </button>
                <button
                  onClick={() => cancelMutation.mutate(cancelModalBooking.id)}
                  disabled={cancelMutation.isPending}
                  className="flex-1 px-4 py-3 rounded-xl font-semibold bg-red-600 text-white hover:bg-red-700 flex items-center justify-center gap-2 transition-colors"
                >
                  {cancelMutation.isPending ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      Cancelling...
                    </>
                  ) : (
                    'Confirm Cancel'
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Toast */}
      <AnimatePresence>
        {shareToast && (
          <motion.div
            initial={{ opacity: 0, y: 50 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 50 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 px-6 py-3 rounded-xl shadow-lg flex items-center gap-2 text-sm font-semibold"
          >
            <MessageCircle className="w-4 h-4" />
            Trip details copied to clipboard!
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
