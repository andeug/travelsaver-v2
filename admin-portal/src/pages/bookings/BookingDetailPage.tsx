import { useState } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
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
  Plane,
  Hotel,
  Car,
  Mail,
  Phone,
  MapPin,
  DollarSign,
  RefreshCcw,
  MessageSquare,
  Send,
  FileText,
  AlertTriangle,
  ChevronRight,
  Shield,
  Printer,
  Copy,
  ExternalLink,
} from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { format, formatDistanceToNow } from 'date-fns'
import { bookingsApi, usersApi, supportApi, paymentsApi } from '../../services/api'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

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
  updated_at?: string
  num_guests: number
  payment_method?: string
  payment_status?: string
  special_requests?: string
  confirmation_number?: string
  destination_name?: string
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatDate(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    return format(new Date(dateStr), 'EEE, MMMM d, yyyy')
  } catch {
    return '-'
  }
}

function formatDateTime(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    return format(new Date(dateStr), 'MMM d, yyyy h:mm a')
  } catch {
    return '-'
  }
}

function timeAgo(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    return formatDistanceToNow(new Date(dateStr), { addSuffix: true })
  } catch {
    return '-'
  }
}

function calculateNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0
  const diff = new Date(checkOut).getTime() - new Date(checkIn).getTime()
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
}

function getStatusColor(status: string): string {
  switch (status) {
    case 'confirmed': return 'badge-success'
    case 'pending': return 'badge-warning'
    case 'cancelled': return 'badge-danger'
    case 'completed': return 'badge-success'
    default: return 'badge-info'
  }
}

function getStatusIcon(status: string) {
  switch (status) {
    case 'confirmed': return <CheckCircle size={20} className="text-green-600" />
    case 'pending': return <Clock size={20} className="text-amber-600" />
    case 'cancelled': return <XCircle size={20} className="text-red-600" />
    case 'completed': return <CheckCircle size={20} className="text-green-600" />
    default: return <Clock size={20} className="text-gray-500" />
  }
}

function getBookingTypeIcon(type: string) {
  switch (type?.toLowerCase()) {
    case 'hotel': return <Hotel size={18} className="text-primary-700" />
    case 'flight': return <Plane size={18} className="text-primary-700" />
    case 'car': return <Car size={18} className="text-primary-700" />
    default: return <Plane size={18} className="text-primary-700" />
  }
}

function copyToClipboard(text: string) {
  navigator.clipboard.writeText(text).catch(() => {})
}

/* ------------------------------------------------------------------ */
/*  Timeline Step                                                      */
/* ------------------------------------------------------------------ */

function TimelineStep({
  label,
  date,
  isActive,
  isCompleted,
  isCancelled,
}: {
  label: string
  date?: string
  isActive: boolean
  isCompleted: boolean
  isCancelled?: boolean
}) {
  return (
    <div className="flex items-center gap-3 relative">
      <div
        className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
          isCancelled
            ? 'bg-red-100 dark:bg-red-900/30'
            : isCompleted
              ? 'bg-green-100 dark:bg-green-900/30'
              : isActive
                ? 'bg-primary-100 dark:bg-primary-900 ring-4 ring-primary-100 dark:ring-primary-900/40'
                : 'bg-gray-100 dark:bg-secondary-700'
        }`}
      >
        {isCancelled ? (
          <XCircle size={16} className="text-red-600" />
        ) : isCompleted ? (
          <CheckCircle size={16} className="text-green-600" />
        ) : isActive ? (
          <div className="w-3 h-3 rounded-full bg-primary-700 animate-pulse" />
        ) : (
          <div className="w-3 h-3 rounded-full bg-gray-300 dark:bg-secondary-500" />
        )}
      </div>
      <div>
        <p
          className={`text-sm font-medium ${
            isCancelled
              ? 'text-red-600'
              : isCompleted || isActive
                ? 'text-secondary-900 dark:text-white'
                : 'text-secondary-400 dark:text-gray-500'
          }`}
        >
          {label}
        </p>
        {date && (
          <p className="text-xs text-secondary-500 dark:text-gray-400">{formatDateTime(date)}</p>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Refund Dialog (Radix UI)                                           */
/* ------------------------------------------------------------------ */

function RefundDialog({
  open,
  onOpenChange,
  maxAmount,
  onSubmit,
  isLoading,
  isError,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  maxAmount: number
  onSubmit: (amount: number, reason: string) => void
  isLoading: boolean
  isError: boolean
}) {
  const [amount, setAmount] = useState(String(maxAmount))
  const [reason, setReason] = useState('')

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-secondary-800 rounded-xl shadow-xl max-w-md w-full p-6 z-50">
          <Dialog.Title className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
            Issue Refund
          </Dialog.Title>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Refund Amount (KES)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="input-field"
                max={maxAmount}
              />
              <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                Max: KES {maxAmount?.toLocaleString()}
              </p>
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Reason
              </label>
              <select
                onChange={(e) => setReason(e.target.value)}
                value={reason.startsWith('Customer') || reason.startsWith('Service') || reason.startsWith('Duplicate') ? reason : 'custom'}
                className="input-field mb-2"
              >
                <option value="">Select a reason...</option>
                <option value="Customer request">Customer request</option>
                <option value="Service issue">Service issue</option>
                <option value="Duplicate booking">Duplicate booking</option>
                <option value="custom">Custom reason</option>
              </select>
              <textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="input-field"
                rows={3}
                placeholder="Enter details for the refund..."
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                onClick={() => onOpenChange(false)}
                className="btn-secondary flex-1"
              >
                Cancel
              </button>
              <button
                onClick={() => onSubmit(parseFloat(amount), reason)}
                disabled={!amount || !reason.trim() || isLoading}
                className="btn-primary flex-1 flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isLoading ? (
                  <Loader2 size={16} className="animate-spin" />
                ) : (
                  <RefreshCcw size={16} />
                )}
                {isLoading ? 'Processing...' : 'Process Refund'}
              </button>
            </div>
            {isError && (
              <p className="text-sm text-red-500 text-center">Refund failed. Please try again.</p>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function BookingDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [noteText, setNoteText] = useState('')
  const [showRefundDialog, setShowRefundDialog] = useState(false)
  const [copiedId, setCopiedId] = useState(false)

  /* ---- Queries ---- */
  const { data, isLoading, isError } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => bookingsApi.get(id!),
    enabled: !!id,
  })

  const _rawBooking = data?.data ?? null
  // Normalize backend field names to interface names
  const booking: Booking | null = _rawBooking ? {
    ..._rawBooking,
    check_in_date: _rawBooking.check_in_date || _rawBooking.start_date || '',
    check_out_date: _rawBooking.check_out_date || _rawBooking.end_date || '',
    num_guests: _rawBooking.num_guests ?? _rawBooking.travelers_count ?? 1,
  } : null

  // User info
  const userQuery = useQuery({
    queryKey: ['booking-user', booking?.user_id],
    queryFn: () => usersApi.get(booking!.user_id),
    enabled: !!booking?.user_id,
  })
  const user = userQuery.data?.data

  // Sub-bookings
  const hotelQuery = useQuery({
    queryKey: ['booking-hotel', id],
    queryFn: () => bookingsApi.hotel(id!),
    enabled: !!id && booking?.booking_type === 'hotel',
  })

  const flightQuery = useQuery({
    queryKey: ['booking-flight', id],
    queryFn: () => bookingsApi.flight(id!),
    enabled: !!id && booking?.booking_type === 'flight',
  })

  // Payment history
  const paymentsQuery = useQuery({
    queryKey: ['booking-payments', id],
    queryFn: () => paymentsApi.adminTransactions({ booking_id: id, limit: 20 }),
    enabled: !!id,
  })

  const payments = (() => {
    const raw = paymentsQuery.data?.data
    if (Array.isArray(raw)) return raw
    if (raw?.items) return raw.items
    return []
  })()

  // Related bookings from same user
  const relatedBookingsQuery = useQuery({
    queryKey: ['related-bookings', booking?.user_id],
    queryFn: () => bookingsApi.list({ user_id: booking!.user_id, limit: 5 }),
    enabled: !!booking?.user_id,
  })

  const relatedBookings = (() => {
    const raw = relatedBookingsQuery.data?.data
    const items = Array.isArray(raw) ? raw : raw?.items ?? []
    return items.filter((b: any) => b.id !== id)
  })()

  // Support tickets for this user related to booking
  const ticketsQuery = useQuery({
    queryKey: ['booking-tickets', booking?.user_id],
    queryFn: () => supportApi.tickets({ user_id: booking!.user_id, limit: 5 }),
    enabled: !!booking?.user_id,
  })
  const relatedTickets = (() => {
    const raw = ticketsQuery.data?.data
    return Array.isArray(raw) ? raw : raw?.items ?? []
  })()

  /* ---- Mutations ---- */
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

  const refundMutation = useMutation({
    mutationFn: ({ amount, reason }: { amount: number; reason: string }) =>
      paymentsApi.adminRefund({
        booking_id: id,
        amount,
        reason,
      }),
    onSuccess: () => {
      setShowRefundDialog(false)
      queryClient.invalidateQueries({ queryKey: ['booking', id] })
      queryClient.invalidateQueries({ queryKey: ['booking-payments', id] })
    },
  })

  /* ---- Loading / Error ---- */
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 size={40} className="animate-spin text-primary-700" />
        <span className="ml-3 text-lg text-secondary-600 dark:text-gray-400">Loading booking details...</span>
      </div>
    )
  }

  if (isError || !booking) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link to="/bookings" className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Booking Not Found</h1>
        </div>
        <div className="card text-center py-12">
          <AlertTriangle size={48} className="text-amber-500 mx-auto mb-4" />
          <p className="text-red-500 mb-4">Failed to load booking details.</p>
          <Link to="/bookings" className="btn-primary">Back to Bookings</Link>
        </div>
      </div>
    )
  }

  const nights = calculateNights(booking.check_in_date, booking.check_out_date)

  // Timeline stages
  const statusOrder = ['pending', 'confirmed', 'completed']
  const currentIndex = statusOrder.indexOf(booking.status)
  const isCancelled = booking.status === 'cancelled'

  const userName = user
    ? `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email
    : booking.user_id

  const hotelData = hotelQuery.data?.data
  const flightData = flightQuery.data?.data

  const handleCopyId = () => {
    copyToClipboard(booking.id)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 2000)
  }

  // Total paid
  const totalPaid = payments
    .filter((p: any) => p.type !== 'refund' && (p.status === 'completed' || p.status === 'success'))
    .reduce((s: number, p: any) => s + (p.amount ?? 0), 0)
  const totalRefunded = payments
    .filter((p: any) => p.type === 'refund')
    .reduce((s: number, p: any) => s + (p.amount ?? 0), 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/bookings" className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
            <ArrowLeft size={20} />
          </Link>
          <div>
            <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Booking Details</h1>
            <div className="flex items-center gap-2 mt-1">
              <button
                onClick={handleCopyId}
                className="font-mono text-sm text-secondary-500 hover:text-primary-700 flex items-center gap-1 transition-colors"
                title="Copy booking ID"
              >
                {booking.id}
                <Copy size={12} />
              </button>
              {copiedId && <span className="text-xs text-green-600 font-medium">Copied!</span>}
              {booking.confirmation_number && (
                <span className="text-xs bg-gray-100 dark:bg-secondary-700 px-2 py-0.5 rounded">
                  Conf# {booking.confirmation_number}
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => window.print()}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 dark:text-gray-400"
            title="Print"
          >
            <Printer size={18} />
          </button>
          {getStatusIcon(booking.status)}
          <span className={`badge text-lg px-4 py-2 ${getStatusColor(booking.status)}`}>
            {booking.status ? booking.status.charAt(0).toUpperCase() + booking.status.slice(1) : 'Unknown'}
          </span>
        </div>
      </div>

      {/* Booking Timeline */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">Booking Timeline</h3>
        <div className="flex items-center gap-0">
          {[
            { label: 'Created', date: booking.created_at },
            { label: 'Payment', date: booking.status !== 'pending' ? booking.updated_at || booking.created_at : undefined },
            { label: 'Confirmed', date: booking.status === 'confirmed' || booking.status === 'completed' ? booking.updated_at : undefined },
            { label: 'Completed', date: booking.status === 'completed' ? booking.updated_at : undefined },
          ].map((step, i) => {
            const isCompleted = isCancelled ? i === 0 : i < currentIndex + 1
            const isActive = isCancelled ? false : i === currentIndex
            return (
              <div key={step.label} className="flex items-center flex-1">
                <TimelineStep
                  label={step.label}
                  date={step.date}
                  isActive={isActive}
                  isCompleted={isCompleted}
                  isCancelled={isCancelled && i > 0}
                />
                {i < 3 && (
                  <div
                    className={`flex-1 h-0.5 mx-2 ${
                      isCompleted && !isCancelled ? 'bg-green-400' : 'bg-gray-200 dark:bg-secondary-700'
                    }`}
                  />
                )}
              </div>
            )
          })}
        </div>
        {isCancelled && (
          <div className="mt-4 p-3 bg-red-50 dark:bg-red-900/20 rounded-lg flex items-center gap-2">
            <XCircle size={16} className="text-red-600" />
            <p className="text-sm text-red-700 dark:text-red-400">
              This booking was cancelled{booking.updated_at ? ` on ${formatDateTime(booking.updated_at)}` : ''}.
            </p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content - Left */}
        <div className="lg:col-span-2 space-y-6">
          {/* Booking Overview */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Booking Overview</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-6">
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Booking Type</p>
                <div className="flex items-center gap-2">
                  {getBookingTypeIcon(booking.booking_type)}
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
                    {booking.num_guests || '-'} guest{(booking.num_guests ?? 0) !== 1 ? 's' : ''}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Destination</p>
                <div className="flex items-center gap-2">
                  <MapPin size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">
                    {booking.destination_name || booking.destination_id || '-'}
                  </p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Check-in</p>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">{formatDate(booking.check_in_date)}</p>
                </div>
              </div>
              <div>
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Check-out</p>
                <div className="flex items-center gap-2">
                  <Calendar size={16} className="text-primary-700" />
                  <p className="font-semibold text-secondary-900 dark:text-white">{formatDate(booking.check_out_date)}</p>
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
            </div>
            {booking.special_requests && (
              <div className="mt-4 pt-4 border-t border-gray-200 dark:border-secondary-700">
                <p className="text-sm text-secondary-600 dark:text-gray-400 mb-1">Special Requests</p>
                <p className="text-sm text-secondary-900 dark:text-white bg-gray-50 dark:bg-secondary-700 p-3 rounded-lg">
                  {booking.special_requests}
                </p>
              </div>
            )}
          </div>

          {/* Customer Info Card */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Customer Information</h3>
              {user && (
                <button
                  onClick={() => navigate(`/users/${booking.user_id}`)}
                  className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1"
                >
                  View Profile <ChevronRight size={16} />
                </button>
              )}
            </div>
            {userQuery.isLoading ? (
              <div className="flex items-center gap-2 py-4">
                <Loader2 size={18} className="animate-spin text-primary-700" />
                <span className="text-sm text-secondary-500 dark:text-gray-400">Loading customer info...</span>
              </div>
            ) : user ? (
              <div className="flex items-start gap-4">
                <img
                  src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`}
                  alt={userName}
                  className="w-14 h-14 rounded-full border-2 border-gray-200 dark:border-secondary-600"
                />
                <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Name</p>
                    <p className="text-sm font-semibold text-secondary-900 dark:text-white">{userName}</p>
                  </div>
                  <div>
                    <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Email</p>
                    <div className="flex items-center gap-1">
                      <Mail size={12} className="text-secondary-400 dark:text-gray-500" />
                      <p className="text-sm text-secondary-700 dark:text-gray-300">{user.email}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Phone</p>
                    <div className="flex items-center gap-1">
                      <Phone size={12} className="text-secondary-400 dark:text-gray-500" />
                      <p className="text-sm text-secondary-700 dark:text-gray-300">{user.phone ?? '-'}</p>
                    </div>
                  </div>
                  <div>
                    <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Role / Tier</p>
                    <div className="flex items-center gap-1">
                      <Shield size={12} className="text-secondary-400 dark:text-gray-500" />
                      <p className="text-sm text-secondary-700 dark:text-gray-300 capitalize">
                        {user.role ?? '-'}{user.tier ? ` / ${user.tier}` : ''}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div>
                <p className="text-sm text-secondary-500 dark:text-gray-400">User ID: <span className="font-mono">{booking.user_id}</span></p>
              </div>
            )}
          </div>

          {/* Payment History */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Payment History</h3>
              {payments.length > 0 && (
                <div className="flex items-center gap-4 text-sm">
                  <span className="text-green-600 font-medium">Paid: KES {totalPaid.toLocaleString()}</span>
                  {totalRefunded > 0 && (
                    <span className="text-red-600 font-medium">Refunded: KES {totalRefunded.toLocaleString()}</span>
                  )}
                </div>
              )}
            </div>
            {paymentsQuery.isLoading ? (
              <div className="flex items-center gap-2 py-4">
                <Loader2 size={18} className="animate-spin text-primary-700" />
                <span className="text-sm text-secondary-500 dark:text-gray-400">Loading payments...</span>
              </div>
            ) : payments.length === 0 ? (
              <div className="text-center py-6">
                <CreditCard size={32} className="text-secondary-300 dark:text-secondary-600 mx-auto mb-2" />
                <p className="text-sm text-secondary-500 dark:text-gray-400">No payment records found.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {payments.map((payment: any, i: number) => (
                  <div
                    key={payment.id || i}
                    className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg"
                  >
                    <div className="flex items-center gap-3">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        payment.type === 'refund'
                          ? 'bg-red-100 dark:bg-red-900/30'
                          : 'bg-green-100 dark:bg-green-900/30'
                      }`}>
                        {payment.type === 'refund' ? (
                          <RefreshCcw size={14} className="text-red-600" />
                        ) : (
                          <DollarSign size={14} className="text-green-600" />
                        )}
                      </div>
                      <div>
                        <p className="text-sm font-medium text-secondary-900 dark:text-white capitalize">
                          {payment.type ?? payment.transaction_type ?? 'Payment'}
                        </p>
                        <p className="text-xs text-secondary-500 dark:text-gray-400">
                          {payment.method ?? payment.payment_method ?? '-'} - {formatDateTime(payment.created_at ?? payment.date)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`font-semibold text-sm ${
                        payment.type === 'refund' ? 'text-red-600' : 'text-green-600'
                      }`}>
                        {payment.type === 'refund' ? '-' : '+'}KES {(payment.amount ?? 0).toLocaleString()}
                      </p>
                      <span className={`text-xs ${
                        payment.status === 'completed' || payment.status === 'success'
                          ? 'text-green-500'
                          : payment.status === 'failed'
                            ? 'text-red-500'
                            : 'text-amber-500'
                      }`}>
                        {payment.status ?? 'pending'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Sub-Bookings */}
          {(hotelData || flightData) && (
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
                Sub-Booking Details
              </h3>
              {hotelData && (
                <div className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg mb-3">
                  <div className="flex items-center gap-2 mb-3">
                    <Hotel size={18} className="text-primary-700" />
                    <h4 className="font-semibold text-secondary-900 dark:text-white">Hotel</h4>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Hotel Name</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{hotelData.hotel_name ?? hotelData.name ?? '-'}</p>
                    </div>
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Room Type</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{hotelData.room_type ?? '-'}</p>
                    </div>
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Check-in</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{formatDate(hotelData.check_in_date ?? '')}</p>
                    </div>
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Check-out</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{formatDate(hotelData.check_out_date ?? '')}</p>
                    </div>
                  </div>
                </div>
              )}
              {flightData && (
                <div className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg">
                  <div className="flex items-center gap-2 mb-3">
                    <Plane size={18} className="text-primary-700" />
                    <h4 className="font-semibold text-secondary-900 dark:text-white">Flight</h4>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Airline</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{flightData.airline ?? '-'}</p>
                    </div>
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Flight Number</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{flightData.flight_number ?? '-'}</p>
                    </div>
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Departure</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{flightData.departure ?? '-'}</p>
                    </div>
                    <div>
                      <p className="text-secondary-500 dark:text-gray-400">Arrival</p>
                      <p className="font-medium text-secondary-900 dark:text-white">{flightData.arrival ?? '-'}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Internal Notes */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Internal Notes</h3>
            <div className="space-y-3 mb-4">
              <div className="flex gap-3 p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
                  <FileText size={14} className="text-blue-600" />
                </div>
                <div>
                  <p className="text-sm text-secondary-900 dark:text-white">Booking created</p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">{formatDateTime(booking.created_at)} - System</p>
                </div>
              </div>
              {booking.status !== 'pending' && (
                <div className="flex gap-3 p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                  <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                    booking.status === 'cancelled' ? 'bg-red-100 dark:bg-red-900/30' : 'bg-green-100 dark:bg-green-900/30'
                  }`}>
                    {booking.status === 'cancelled' ? (
                      <XCircle size={14} className="text-red-600" />
                    ) : (
                      <CheckCircle size={14} className="text-green-600" />
                    )}
                  </div>
                  <div>
                    <p className="text-sm text-secondary-900 dark:text-white">
                      Booking {booking.status}
                    </p>
                    <p className="text-xs text-secondary-500 dark:text-gray-400">
                      {formatDateTime(booking.updated_at || booking.created_at)} - Admin
                    </p>
                  </div>
                </div>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Add an internal note..."
                value={noteText}
                onChange={(e) => setNoteText(e.target.value)}
                className="input-field flex-1"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && noteText.trim()) {
                    setNoteText('')
                  }
                }}
              />
              <button
                onClick={async () => {
                  if (noteText.trim()) {
                    try {
                      await bookingsApi.addNote(id!, noteText.trim())
                    } catch { /* non-fatal */ }
                    setNoteText('')
                    queryClient.invalidateQueries({ queryKey: ['booking', id] })
                  }
                }}
                disabled={!noteText.trim()}
                className="btn-primary flex items-center gap-2 disabled:opacity-50"
              >
                <Send size={16} />
                Add
              </button>
            </div>
          </div>

          {/* Related Bookings from Same User */}
          {relatedBookings.length > 0 && (
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Other Bookings by This Customer</h3>
                <button
                  onClick={() => navigate(`/users/${booking.user_id}`)}
                  className="text-primary-700 text-sm font-medium flex items-center gap-1"
                >
                  View All <ExternalLink size={14} />
                </button>
              </div>
              <div className="space-y-2">
                {relatedBookings.slice(0, 5).map((rb: any) => (
                  <div
                    key={rb.id}
                    onClick={() => navigate(`/bookings/${rb.id}`)}
                    className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-600 cursor-pointer transition-all"
                  >
                    <div className="flex items-center gap-3">
                      {getBookingTypeIcon(rb.booking_type)}
                      <div>
                        <p className="text-sm font-medium text-secondary-900 dark:text-white capitalize">
                          {rb.booking_type ?? '-'} - {rb.destination_name ?? rb.id?.slice(0, 8)}
                        </p>
                        <p className="text-xs text-secondary-500 dark:text-gray-400">{timeAgo(rb.created_at)}</p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-semibold text-secondary-900 dark:text-white">
                        KES {(rb.total_amount ?? 0).toLocaleString()}
                      </p>
                      <span className={`badge text-xs ${getStatusColor(rb.status)}`}>
                        {(rb.status ?? 'unknown').charAt(0).toUpperCase() + (rb.status ?? 'unknown').slice(1)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Payment Summary */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Payment Summary</h3>
            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-secondary-500 dark:text-gray-400">Subtotal</span>
                <span className="font-medium text-secondary-900 dark:text-white">
                  KES {booking.total_amount?.toLocaleString() ?? '0'}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-secondary-500 dark:text-gray-400">Taxes & Fees</span>
                <span className="font-medium text-secondary-900 dark:text-white">Included</span>
              </div>
              {totalRefunded > 0 && (
                <div className="flex justify-between text-sm">
                  <span className="text-red-500">Refunded</span>
                  <span className="font-medium text-red-600">-KES {totalRefunded.toLocaleString()}</span>
                </div>
              )}
              <div className="pt-3 border-t border-gray-200 dark:border-secondary-700 flex justify-between">
                <span className="font-semibold text-secondary-900 dark:text-white">Total</span>
                <div className="text-right">
                  <p className="text-2xl font-bold text-primary-700">
                    KES {booking.total_amount?.toLocaleString() ?? '0'}
                  </p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">{booking.currency || 'KES'}</p>
                </div>
              </div>
              {nights > 0 && booking.total_amount > 0 && (
                <div className="flex justify-between text-sm pt-2">
                  <span className="text-secondary-500 dark:text-gray-400">Per Night</span>
                  <span className="font-medium text-secondary-700 dark:text-gray-300">
                    KES {Math.round(booking.total_amount / nights).toLocaleString()}
                  </span>
                </div>
              )}
              {booking.payment_method && (
                <div className="flex justify-between text-sm">
                  <span className="text-secondary-500 dark:text-gray-400">Method</span>
                  <span className="font-medium text-secondary-700 dark:text-gray-300 capitalize flex items-center gap-1">
                    <CreditCard size={12} /> {booking.payment_method}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Status + Actions */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Actions</h3>

            <div className="space-y-2">
              {booking.status === 'pending' && (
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
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors font-medium text-sm"
                >
                  {cancelMutation.isPending ? (
                    <Loader2 size={18} className="animate-spin" />
                  ) : (
                    <XCircle size={18} />
                  )}
                  {cancelMutation.isPending ? 'Cancelling...' : 'Cancel Booking'}
                </button>
              )}

              {(booking.status === 'confirmed' || booking.status === 'completed' || booking.status === 'cancelled') && (
                <button
                  onClick={() => setShowRefundDialog(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-amber-300 dark:border-amber-700 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-900/20 transition-colors font-medium text-sm"
                >
                  <RefreshCcw size={18} />
                  Issue Refund
                </button>
              )}

              {user && (
                <button
                  onClick={() => {
                    // Would open email / messaging
                  }}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors font-medium text-sm"
                >
                  <MessageSquare size={18} />
                  Contact Customer
                </button>
              )}

              {(confirmMutation.isError || cancelMutation.isError) && (
                <p className="text-sm text-red-500 text-center mt-2">
                  Action failed. Please try again.
                </p>
              )}

              {(confirmMutation.isSuccess || cancelMutation.isSuccess) && (
                <p className="text-sm text-green-600 text-center mt-2">
                  Booking status updated successfully.
                </p>
              )}
            </div>
          </div>

          {/* Related Support Tickets */}
          {relatedTickets.length > 0 && (
            <div className="card">
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Related Tickets</h3>
              <div className="space-y-2">
                {relatedTickets.slice(0, 3).map((ticket: any) => (
                  <div
                    key={ticket.id}
                    onClick={() => navigate(`/support/tickets/${ticket.id}`)}
                    className="p-2.5 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-lg transition-all cursor-pointer"
                  >
                    <p className="text-sm font-medium text-secondary-900 dark:text-white truncate">
                      {ticket.subject ?? ticket.title ?? `Ticket #${ticket.id}`}
                    </p>
                    <div className="flex items-center gap-2 mt-1">
                      <span className={`text-xs ${
                        ticket.status === 'open' ? 'text-amber-600' : 'text-green-600'
                      }`}>
                        {(ticket.status ?? 'open').charAt(0).toUpperCase() + (ticket.status ?? 'open').slice(1)}
                      </span>
                      <span className="text-xs text-secondary-400 dark:text-gray-500">{timeAgo(ticket.created_at)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Reference IDs */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">Reference IDs</h3>
            <div className="space-y-3">
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Booking ID</p>
                <p className="font-mono text-xs text-secondary-700 dark:text-gray-300 mt-1 break-all">{booking.id}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">User ID</p>
                <button
                  onClick={() => navigate(`/users/${booking.user_id}`)}
                  className="font-mono text-xs text-primary-700 mt-1 hover:underline break-all"
                >
                  {booking.user_id}
                </button>
              </div>
              {booking.destination_id && (
                <div>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Destination ID</p>
                  <p className="font-mono text-xs text-secondary-700 dark:text-gray-300 mt-1 break-all">
                    {booking.destination_id}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Created</p>
                <p className="text-xs text-secondary-700 dark:text-gray-300 mt-1">{formatDateTime(booking.created_at)}</p>
              </div>
              {booking.updated_at && (
                <div>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 uppercase font-semibold">Last Updated</p>
                  <p className="text-xs text-secondary-700 dark:text-gray-300 mt-1">{formatDateTime(booking.updated_at)}</p>
                </div>
              )}
            </div>
          </div>

          <Link to="/bookings" className="btn-secondary w-full block text-center">
            Back to Bookings
          </Link>
        </div>
      </div>

      {/* Refund Dialog */}
      <RefundDialog
        open={showRefundDialog}
        onOpenChange={setShowRefundDialog}
        maxAmount={booking.total_amount}
        onSubmit={(amount, reason) => refundMutation.mutate({ amount, reason })}
        isLoading={refundMutation.isPending}
        isError={refundMutation.isError}
      />
    </div>
  )
}
