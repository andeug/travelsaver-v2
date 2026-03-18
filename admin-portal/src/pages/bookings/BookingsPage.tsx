import { useState, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Calendar,
  Download,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ChevronDown,
  Filter,
  CheckSquare,
  Square,
  X,
  Briefcase,
  DollarSign,
  Clock,
  CheckCircle,
  XCircle,
  CreditCard,
  ArrowUpDown,
  AlertTriangle,
  RefreshCw,
  Printer,
} from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import { format } from 'date-fns'
import { bookingsApi } from '../../services/api'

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
  num_guests: number
  payment_method?: string
  user_email?: string
  destination_name?: string
}

type SortField = 'created_at' | 'total_amount' | 'check_in_date' | 'status' | 'booking_type'
type SortDir = 'asc' | 'desc'

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatDate(dateStr: string): string {
  if (!dateStr) return '-'
  try {
    return format(new Date(dateStr), 'MMM d, yyyy')
  } catch {
    return '-'
  }
}

function calculateNights(checkIn: string, checkOut: string): number {
  if (!checkIn || !checkOut) return 0
  const diff = new Date(checkOut).getTime() - new Date(checkIn).getTime()
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
}

function downloadCSV(data: Booking[], filename: string) {
  const headers = [
    'Booking ID',
    'Type',
    'Status',
    'Guests',
    'Check-in',
    'Check-out',
    'Amount',
    'Currency',
    'Payment Method',
    'User Email',
    'Destination',
    'Created',
  ]
  const rows = data.map((b) => [
    b.id,
    b.booking_type,
    b.status,
    b.num_guests,
    b.check_in_date,
    b.check_out_date,
    b.total_amount,
    b.currency || 'KES',
    b.payment_method || '',
    b.user_email || '',
    b.destination_name || '',
    b.created_at,
  ])
  const escapeCsv = (val: any) => {
    const str = String(val ?? '')
    return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str
  }
  const csv = [headers.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

/* ------------------------------------------------------------------ */
/*  Status Badge                                                       */
/* ------------------------------------------------------------------ */

function getStatusBadge(status: string): string {
  switch (status) {
    case 'confirmed':
    case 'completed':
      return 'badge-success'
    case 'pending':
      return 'badge-warning'
    case 'cancelled':
      return 'badge-danger'
    default:
      return 'badge-info'
  }
}

function getStatusIcon(status: string) {
  switch (status) {
    case 'confirmed':
    case 'completed':
      return <CheckCircle size={14} className="text-green-500" />
    case 'pending':
      return <Clock size={14} className="text-amber-500" />
    case 'cancelled':
      return <XCircle size={14} className="text-red-500" />
    default:
      return <Clock size={14} className="text-gray-500" />
  }
}

/* ------------------------------------------------------------------ */
/*  Sortable Header                                                    */
/* ------------------------------------------------------------------ */

function SortableHeader({
  label,
  field,
  currentField,
  currentDir,
  onSort,
}: {
  label: string
  field: SortField
  currentField: SortField
  currentDir: SortDir
  onSort: (f: SortField) => void
}) {
  const isActive = currentField === field
  return (
    <th
      className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase cursor-pointer hover:bg-gray-100 dark:hover:bg-secondary-600 select-none transition-colors"
      onClick={() => onSort(field)}
    >
      <div className="flex items-center gap-1">
        {label}
        {isActive ? (
          currentDir === 'asc' ? (
            <ChevronUp size={14} />
          ) : (
            <ChevronDown size={14} />
          )
        ) : (
          <ArrowUpDown size={12} className="opacity-40" />
        )}
      </div>
    </th>
  )
}

/* ------------------------------------------------------------------ */
/*  Bulk Action Confirmation Dialog                                    */
/* ------------------------------------------------------------------ */

function BulkActionDialog({
  open,
  onOpenChange,
  action,
  count,
  onConfirm,
  isLoading,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  action: 'confirm' | 'cancel'
  count: number
  onConfirm: () => void
  isLoading: boolean
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-secondary-800 rounded-xl shadow-xl max-w-md w-full p-6 z-50">
          <Dialog.Title className="text-lg font-bold text-secondary-900 dark:text-white mb-2">
            {action === 'confirm' ? 'Confirm Bookings' : 'Cancel Bookings'}
          </Dialog.Title>
          <Dialog.Description className="text-sm text-secondary-600 dark:text-gray-400 mb-6">
            Are you sure you want to {action === 'confirm' ? 'confirm' : 'cancel'}{' '}
            <strong>{count} booking{count !== 1 ? 's' : ''}</strong>? This action cannot be easily undone.
          </Dialog.Description>
          <div className="flex items-center gap-3">
            <button
              onClick={() => onOpenChange(false)}
              className="btn-secondary flex-1"
              disabled={isLoading}
            >
              Go Back
            </button>
            <button
              onClick={onConfirm}
              disabled={isLoading}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors disabled:opacity-50 ${
                action === 'confirm'
                  ? 'bg-green-600 hover:bg-green-700'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              {isLoading ? (
                <Loader2 size={16} className="animate-spin" />
              ) : action === 'confirm' ? (
                <CheckCircle size={16} />
              ) : (
                <XCircle size={16} />
              )}
              {isLoading ? 'Processing...' : action === 'confirm' ? 'Confirm All' : 'Cancel All'}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function BookingsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Filters
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [dateStart, setDateStart] = useState('')
  const [dateEnd, setDateEnd] = useState('')
  const [amountMin, setAmountMin] = useState('')
  const [amountMax, setAmountMax] = useState('')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(15)

  // Sort
  const [sortField, setSortField] = useState<SortField>('created_at')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  // Selection for bulk actions
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Bulk action dialog
  const [bulkDialogAction, setBulkDialogAction] = useState<'confirm' | 'cancel'>('confirm')
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false)
  const [bulkLoading, setBulkLoading] = useState(false)

  // Query
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['bookings', statusFilter, typeFilter, searchTerm, page, pageSize],
    queryFn: () =>
      bookingsApi.list({
        status: statusFilter !== 'all' ? statusFilter : undefined,
        booking_type: typeFilter !== 'all' ? typeFilter : undefined,
        limit: pageSize,
        skip: (page - 1) * pageSize,
      }),
  })

  const allBookings: Booking[] = useMemo(() => {
    const raw = data?.data
    const items: any[] = Array.isArray(raw) ? raw : (raw?.items && Array.isArray(raw.items)) ? raw.items : []
    // Normalize backend field names (start_date/end_date/travelers_count) to interface names
    return items.map((b: any) => ({
      ...b,
      check_in_date: b.check_in_date || b.start_date || '',
      check_out_date: b.check_out_date || b.end_date || '',
      num_guests: b.num_guests ?? b.travelers_count ?? 1,
    }))
  }, [data])

  const totalCount: number = data?.data?.total ?? allBookings.length

  // Client-side filtering for search, date range, amount range, payment method
  const filteredBookings = useMemo(() => {
    let result = [...allBookings]

    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      result = result.filter(
        (b) =>
          b.id?.toLowerCase().includes(term) ||
          b.booking_type?.toLowerCase().includes(term) ||
          b.destination_id?.toLowerCase().includes(term) ||
          b.user_id?.toLowerCase().includes(term) ||
          b.user_email?.toLowerCase().includes(term) ||
          b.destination_name?.toLowerCase().includes(term),
      )
    }

    if (dateStart) {
      const start = new Date(dateStart).getTime()
      result = result.filter((b) => new Date(b.check_in_date || b.created_at).getTime() >= start)
    }
    if (dateEnd) {
      const end = new Date(dateEnd).getTime()
      result = result.filter((b) => new Date(b.check_out_date || b.created_at).getTime() <= end)
    }

    if (amountMin) {
      const min = parseFloat(amountMin)
      result = result.filter((b) => (b.total_amount ?? 0) >= min)
    }
    if (amountMax) {
      const max = parseFloat(amountMax)
      result = result.filter((b) => (b.total_amount ?? 0) <= max)
    }

    if (paymentFilter !== 'all') {
      result = result.filter((b) => b.payment_method === paymentFilter)
    }

    // Sort
    result.sort((a, b) => {
      let valA: any, valB: any
      switch (sortField) {
        case 'total_amount':
          valA = a.total_amount ?? 0
          valB = b.total_amount ?? 0
          break
        case 'check_in_date':
          valA = new Date(a.check_in_date || '').getTime()
          valB = new Date(b.check_in_date || '').getTime()
          break
        case 'status':
          valA = a.status
          valB = b.status
          break
        case 'booking_type':
          valA = a.booking_type
          valB = b.booking_type
          break
        default:
          valA = new Date(a.created_at || '').getTime()
          valB = new Date(b.created_at || '').getTime()
      }
      if (valA < valB) return sortDir === 'asc' ? -1 : 1
      if (valA > valB) return sortDir === 'asc' ? 1 : -1
      return 0
    })

    return result
  }, [allBookings, searchTerm, dateStart, dateEnd, amountMin, amountMax, paymentFilter, sortField, sortDir])

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  // Stats
  const stats = useMemo(() => {
    const total = totalCount
    const confirmed = allBookings.filter((b) => b.status === 'confirmed').length
    const pending = allBookings.filter((b) => b.status === 'pending').length
    const cancelled = allBookings.filter((b) => b.status === 'cancelled').length
    const completed = allBookings.filter((b) => b.status === 'completed').length
    const revenue = allBookings.reduce((sum, b) => sum + (b.total_amount || 0), 0)
    const avgValue = allBookings.length > 0 ? revenue / allBookings.length : 0
    return { total, confirmed, pending, cancelled, completed, revenue, avgValue }
  }, [allBookings, totalCount])

  // Sort handler
  const handleSort = useCallback(
    (field: SortField) => {
      if (sortField === field) {
        setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
      } else {
        setSortField(field)
        setSortDir('desc')
      }
    },
    [sortField],
  )

  // Selection
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredBookings.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredBookings.map((b) => b.id)))
    }
  }

  const clearFilters = () => {
    setSearchTerm('')
    setStatusFilter('all')
    setTypeFilter('all')
    setPaymentFilter('all')
    setDateStart('')
    setDateEnd('')
    setAmountMin('')
    setAmountMax('')
    setPage(1)
  }

  const hasActiveFilters =
    statusFilter !== 'all' ||
    typeFilter !== 'all' ||
    paymentFilter !== 'all' ||
    dateStart ||
    dateEnd ||
    amountMin ||
    amountMax ||
    searchTerm

  // Bulk action handlers
  const handleBulkAction = async (action: 'confirm' | 'cancel') => {
    setBulkLoading(true)
    const apiFn = action === 'confirm' ? bookingsApi.confirm : bookingsApi.cancel
    await Promise.all(
      Array.from(selectedIds).map((id) => apiFn(id).catch(() => null)),
    )
    setBulkLoading(false)
    setBulkDialogOpen(false)
    setSelectedIds(new Set())
    queryClient.invalidateQueries({ queryKey: ['bookings'] })
    refetch()
  }

  const openBulkDialog = (action: 'confirm' | 'cancel') => {
    setBulkDialogAction(action)
    setBulkDialogOpen(true)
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
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 dark:text-gray-400"
            title="Refresh"
          >
            <RefreshCw size={18} />
          </button>
          <button
            onClick={() => window.print()}
            className="btn-secondary flex items-center gap-2"
          >
            <Printer size={18} />
            Print
          </button>
          <button
            onClick={() => downloadCSV(filteredBookings, `bookings-export-${format(new Date(), 'yyyy-MM-dd')}.csv`)}
            className="btn-secondary flex items-center gap-2"
          >
            <Download size={18} />
            Export CSV
          </button>
        </div>
      </div>

      {/* Stats Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-7 gap-3">
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <Briefcase size={16} className="text-secondary-500 dark:text-secondary-400" />
            <p className="text-secondary-500 dark:text-secondary-400 text-xs font-medium">Total</p>
          </div>
          <p className="text-2xl font-bold text-secondary-900 dark:text-white mt-1">
            {isLoading ? '-' : stats.total}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <CheckCircle size={16} className="text-green-500" />
            <p className="text-green-600 text-xs font-medium">Confirmed</p>
          </div>
          <p className="text-2xl font-bold text-green-600 mt-1">
            {isLoading ? '-' : stats.confirmed}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <Clock size={16} className="text-amber-500" />
            <p className="text-amber-600 text-xs font-medium">Pending</p>
          </div>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {isLoading ? '-' : stats.pending}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <CheckCircle size={16} className="text-blue-500" />
            <p className="text-blue-600 text-xs font-medium">Completed</p>
          </div>
          <p className="text-2xl font-bold text-blue-600 mt-1">
            {isLoading ? '-' : stats.completed}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <XCircle size={16} className="text-red-500" />
            <p className="text-red-600 text-xs font-medium">Cancelled</p>
          </div>
          <p className="text-2xl font-bold text-red-600 mt-1">
            {isLoading ? '-' : stats.cancelled}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <DollarSign size={16} className="text-primary-700" />
            <p className="text-primary-700 text-xs font-medium">Revenue</p>
          </div>
          <p className="text-2xl font-bold text-primary-700 mt-1">
            {isLoading ? '-' : `KES ${(stats.revenue / 1000).toFixed(0)}K`}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <DollarSign size={16} className="text-purple-600" />
            <p className="text-purple-600 text-xs font-medium">Avg Value</p>
          </div>
          <p className="text-2xl font-bold text-purple-600 mt-1">
            {isLoading ? '-' : `KES ${(stats.avgValue / 1000).toFixed(1)}K`}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="lg:col-span-2">
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
              Search
            </label>
            <div className="relative">
              <Search size={18} className="absolute left-3 top-2.5 text-gray-400" />
              <input
                type="text"
                placeholder="Booking ID, user, destination..."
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
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
              Status
            </label>
            <select
              value={statusFilter}
              onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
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
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
              Booking Type
            </label>
            <select
              value={typeFilter}
              onChange={(e) => { setTypeFilter(e.target.value); setPage(1) }}
              className="input-field"
            >
              <option value="all">All Types</option>
              <option value="hotel">Hotel</option>
              <option value="flight">Flight</option>
              <option value="package">Package</option>
              <option value="car">Car Rental</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="btn-secondary flex items-center gap-2 w-full justify-center"
            >
              <Filter size={16} />
              {showAdvancedFilters ? 'Less Filters' : 'More Filters'}
            </button>
          </div>
        </div>

        {/* Advanced Filters */}
        {showAdvancedFilters && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-secondary-700 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Date From
              </label>
              <div className="relative">
                <Calendar size={16} className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="date"
                  className="input-field pl-10"
                  value={dateStart}
                  onChange={(e) => setDateStart(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Date To
              </label>
              <div className="relative">
                <Calendar size={16} className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="date"
                  className="input-field pl-10"
                  value={dateEnd}
                  onChange={(e) => setDateEnd(e.target.value)}
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Payment Method
              </label>
              <select
                value={paymentFilter}
                onChange={(e) => setPaymentFilter(e.target.value)}
                className="input-field"
              >
                <option value="all">All Methods</option>
                <option value="mpesa">M-Pesa</option>
                <option value="card">Card</option>
                <option value="wallet">Wallet</option>
                <option value="bank">Bank Transfer</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Amount Min (KES)
              </label>
              <input
                type="number"
                placeholder="0"
                value={amountMin}
                onChange={(e) => setAmountMin(e.target.value)}
                className="input-field"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Amount Max (KES)
              </label>
              <input
                type="number"
                placeholder="999,999"
                value={amountMax}
                onChange={(e) => setAmountMax(e.target.value)}
                className="input-field"
              />
            </div>
          </div>
        )}

        {/* Active filter chips */}
        {hasActiveFilters && (
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <span className="text-xs text-secondary-500 dark:text-gray-400">Active filters:</span>
            {statusFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Status: {statusFilter}
                <button onClick={() => setStatusFilter('all')}><X size={12} /></button>
              </span>
            )}
            {typeFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Type: {typeFilter}
                <button onClick={() => setTypeFilter('all')}><X size={12} /></button>
              </span>
            )}
            {paymentFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Payment: {paymentFilter}
                <button onClick={() => setPaymentFilter('all')}><X size={12} /></button>
              </span>
            )}
            {dateStart && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                From: {dateStart}
                <button onClick={() => setDateStart('')}><X size={12} /></button>
              </span>
            )}
            {dateEnd && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                To: {dateEnd}
                <button onClick={() => setDateEnd('')}><X size={12} /></button>
              </span>
            )}
            {amountMin && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Min: KES {amountMin}
                <button onClick={() => setAmountMin('')}><X size={12} /></button>
              </span>
            )}
            {amountMax && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Max: KES {amountMax}
                <button onClick={() => setAmountMax('')}><X size={12} /></button>
              </span>
            )}
            <button onClick={clearFilters} className="text-xs text-red-600 hover:text-red-700 font-medium ml-1">
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Bulk Actions Bar */}
      {selectedIds.size > 0 && (
        <div className="card bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CheckSquare size={18} className="text-primary-700" />
              <p className="text-sm font-medium text-primary-700">
                {selectedIds.size} booking{selectedIds.size !== 1 ? 's' : ''} selected
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => openBulkDialog('confirm')}
                className="px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors flex items-center gap-1.5"
              >
                <CheckCircle size={14} />
                Confirm Selected
              </button>
              <button
                onClick={() => openBulkDialog('cancel')}
                className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors flex items-center gap-1.5"
              >
                <XCircle size={14} />
                Cancel Selected
              </button>
              <button
                onClick={() => {
                  const selected = filteredBookings.filter((b) => selectedIds.has(b.id))
                  downloadCSV(selected, `selected-bookings-${format(new Date(), 'yyyy-MM-dd')}.csv`)
                }}
                className="px-3 py-1.5 bg-secondary-600 text-white rounded-lg text-sm font-medium hover:bg-secondary-700 transition-colors flex items-center gap-1.5"
              >
                <Download size={14} />
                Export Selected
              </button>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="px-3 py-1.5 text-secondary-600 dark:text-gray-400 text-sm font-medium hover:text-secondary-800"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Action Confirmation Dialog */}
      <BulkActionDialog
        open={bulkDialogOpen}
        onOpenChange={setBulkDialogOpen}
        action={bulkDialogAction}
        count={selectedIds.size}
        onConfirm={() => handleBulkAction(bulkDialogAction)}
        isLoading={bulkLoading}
      />

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={32} className="animate-spin text-primary-700" />
            <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading bookings...</span>
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center justify-center py-16">
            <AlertTriangle size={40} className="text-amber-500 mb-3" />
            <p className="text-red-500 mb-3">Failed to load bookings.</p>
            <button onClick={() => refetch()} className="btn-primary text-sm">
              Try Again
            </button>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Briefcase size={40} className="text-secondary-300 dark:text-secondary-600 mb-3" />
            <p className="text-secondary-500 dark:text-gray-400">No bookings found.</p>
            {hasActiveFilters && (
              <button onClick={clearFilters} className="text-primary-700 text-sm font-medium mt-2">
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <th className="px-4 py-3 text-left">
                    <button onClick={toggleSelectAll} className="text-secondary-500 dark:text-gray-400 hover:text-secondary-700 dark:hover:text-gray-200">
                      {selectedIds.size === filteredBookings.length && filteredBookings.length > 0 ? (
                        <CheckSquare size={18} className="text-primary-700" />
                      ) : (
                        <Square size={18} />
                      )}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Booking ID
                  </th>
                  <SortableHeader label="Type" field="booking_type" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Guests
                  </th>
                  <SortableHeader label="Check-in" field="check_in_date" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                  <SortableHeader label="Amount" field="total_amount" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                  <SortableHeader label="Status" field="status" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                  <SortableHeader label="Created" field="created_at" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {filteredBookings.map((booking) => {
                  const nights = calculateNights(booking.check_in_date, booking.check_out_date)
                  const isSelected = selectedIds.has(booking.id)
                  return (
                    <tr
                      key={booking.id}
                      className={`hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer ${
                        isSelected ? 'bg-primary-50 dark:bg-primary-900/10' : ''
                      }`}
                    >
                      <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                        <button onClick={() => toggleSelect(booking.id)} className="text-secondary-500 dark:text-gray-400 hover:text-secondary-700 dark:hover:text-gray-200">
                          {isSelected ? (
                            <CheckSquare size={18} className="text-primary-700" />
                          ) : (
                            <Square size={18} />
                          )}
                        </button>
                      </td>
                      <td className="px-6 py-4" onClick={() => navigate(`/bookings/${booking.id}`)}>
                        <span className="font-semibold text-primary-700 dark:text-primary-400 text-sm font-mono">
                          {booking.id?.slice(0, 8)}...
                        </span>
                        {booking.user_email && (
                          <p className="text-xs text-secondary-500 dark:text-gray-400 mt-0.5">
                            {booking.user_email}
                          </p>
                        )}
                        {booking.destination_name && (
                          <p className="text-xs text-secondary-400 dark:text-gray-500 mt-0.5">
                            {booking.destination_name}
                          </p>
                        )}
                      </td>
                      <td className="px-6 py-4" onClick={() => navigate(`/bookings/${booking.id}`)}>
                        <span className="text-sm font-medium text-secondary-700 dark:text-gray-300 capitalize">
                          {booking.booking_type || '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4" onClick={() => navigate(`/bookings/${booking.id}`)}>
                        <span className="text-sm text-secondary-700 dark:text-gray-300">
                          {booking.num_guests || '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4" onClick={() => navigate(`/bookings/${booking.id}`)}>
                        <span className="text-sm text-secondary-600 dark:text-gray-400">
                          {formatDate(booking.check_in_date)}
                          {nights > 0 && (
                            <span className="text-xs text-secondary-400 dark:text-gray-500 block">{nights} nights</span>
                          )}
                        </span>
                      </td>
                      <td className="px-6 py-4" onClick={() => navigate(`/bookings/${booking.id}`)}>
                        <span className="font-semibold text-secondary-900 dark:text-white">
                          KES {booking.total_amount?.toLocaleString() ?? '0'}
                        </span>
                        {booking.payment_method && (
                          <span className="text-xs text-secondary-400 dark:text-gray-500 block capitalize flex items-center gap-1 mt-0.5">
                            <CreditCard size={10} /> {booking.payment_method}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4" onClick={() => navigate(`/bookings/${booking.id}`)}>
                        <span className={`badge text-xs inline-flex items-center gap-1 ${getStatusBadge(booking.status)}`}>
                          {getStatusIcon(booking.status)}
                          {booking.status ? booking.status.charAt(0).toUpperCase() + booking.status.slice(1) : '-'}
                        </span>
                      </td>
                      <td className="px-6 py-4" onClick={() => navigate(`/bookings/${booking.id}`)}>
                        <span className="text-sm text-secondary-600 dark:text-gray-400">
                          {formatDate(booking.created_at)}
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
              Showing {filteredBookings.length} of {totalCount} bookings (page {page} of {totalPages})
            </p>
            <div className="flex items-center gap-1">
              <button
                onClick={() => setPage(1)}
                disabled={page === 1}
                className="px-2 py-1 rounded text-sm text-secondary-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                First
              </button>
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                <ChevronLeft size={18} />
              </button>
              {/* Page numbers */}
              {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                const startPage = Math.max(1, Math.min(page - 2, totalPages - 4))
                const pageNum = startPage + i
                if (pageNum > totalPages) return null
                return (
                  <button
                    key={pageNum}
                    onClick={() => setPage(pageNum)}
                    className={`w-8 h-8 rounded-lg text-sm font-medium transition-all ${
                      pageNum === page
                        ? 'bg-primary-700 text-white'
                        : 'text-secondary-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-secondary-700'
                    }`}
                  >
                    {pageNum}
                  </button>
                )
              })}
              <button
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                <ChevronRight size={18} />
              </button>
              <button
                onClick={() => setPage(totalPages)}
                disabled={page === totalPages}
                className="px-2 py-1 rounded text-sm text-secondary-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Last
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
