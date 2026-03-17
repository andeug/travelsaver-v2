import { useState, useMemo, useCallback } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  Search,
  Building2,
  MapPin,
  Star,
  Phone,
  Mail,
  Calendar,
  DollarSign,
  Clock,
  CheckCircle,
  XCircle,
  Loader2,
  Plus,
  ChevronDown,
  ChevronUp,
  CheckSquare,
  Square,
  Percent,
  RefreshCw,
} from 'lucide-react'
import * as Dialog from '@radix-ui/react-dialog'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { adminApi } from '../../services/api'

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

type PartnerType = 'hotel' | 'tour' | 'transport'
type PartnerStatus = 'active' | 'pending' | 'suspended'

interface Partner {
  id: string
  name: string
  type: PartnerType
  status: PartnerStatus
  location: string
  rating: number
  bookings_count: number
  email: string
  phone: string
  description: string
  commission_rate: number
  contract_start: string
  contract_end: string
  revenue_generated: number
  response_time: string
  cancellation_rate: number
  created_at: string
}

interface PartnerFormData {
  name: string
  type: PartnerType
  email: string
  phone: string
  location: string
  description: string
  commission_rate: number
}

/* ------------------------------------------------------------------ */
/*  Mock Data                                                          */
/* ------------------------------------------------------------------ */

// @ts-ignore -- kept for local dev / seeding
// eslint-disable-next-line @typescript-eslint/no-unused-vars
function generateMockPartners(): Partner[] {
  const names = [
    'Sarova Stanley Hotel', 'Diani Reef Beach Resort', 'Maasai Mara Safari Lodge',
    'Jambo Tours & Travel', 'East Africa Shuttles', 'Kenyatta Conference Centre Hotel',
    'Amboseli Serena Safari Lodge', 'Coastal Expeditions', 'Rift Valley Adventures',
    'Nakuru Heights Hotel', 'Safari Link Transport', 'Watamu Beach Resort',
    'Kilimanjaro Treks Ltd', 'Mombasa Express', 'Lake Naivasha Country Club',
  ]
  const types: PartnerType[] = ['hotel', 'tour', 'transport']
  const statuses: PartnerStatus[] = ['active', 'active', 'active', 'pending', 'suspended']
  const locations = [
    'Nairobi', 'Diani Beach', 'Maasai Mara', 'Nairobi', 'Mombasa',
    'Nairobi', 'Amboseli', 'Watamu', 'Nakuru', 'Nakuru',
    'Nairobi', 'Watamu', 'Kilimanjaro', 'Mombasa', 'Naivasha',
  ]

  return names.map((name, i) => ({
    id: `partner-${String(i + 1).padStart(3, '0')}`,
    name,
    type: types[i % types.length],
    status: statuses[i % statuses.length],
    location: locations[i],
    rating: parseFloat((3.5 + Math.random() * 1.5).toFixed(1)),
    bookings_count: Math.floor(Math.random() * 500) + 20,
    email: `info@${name.toLowerCase().replace(/[^a-z0-9]/g, '')}.co.ke`,
    phone: `+254 7${Math.floor(10000000 + Math.random() * 90000000)}`,
    description: `${name} is a premier ${types[i % types.length]} partner offering excellent services across Kenya.`,
    commission_rate: parseFloat((5 + Math.random() * 15).toFixed(1)),
    contract_start: '2025-01-15',
    contract_end: '2026-12-31',
    revenue_generated: Math.floor(Math.random() * 5000000) + 100000,
    response_time: `${Math.floor(Math.random() * 4) + 1}h ${Math.floor(Math.random() * 59)}m`,
    cancellation_rate: parseFloat((Math.random() * 10).toFixed(1)),
    created_at: new Date(Date.now() - Math.random() * 365 * 24 * 60 * 60 * 1000).toISOString(),
  }))
}

function generatePerformanceData() {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return months.map((month) => ({
    month,
    bookings: Math.floor(Math.random() * 60) + 10,
    revenue: Math.floor(Math.random() * 500000) + 50000,
  }))
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatKES(amount: number): string {
  if (amount >= 1_000_000) return `KES ${(amount / 1_000_000).toFixed(1)}M`
  if (amount >= 1_000) return `KES ${(amount / 1_000).toFixed(1)}K`
  return `KES ${amount.toLocaleString()}`
}

function getStatusBadgeClasses(status: PartnerStatus): string {
  switch (status) {
    case 'active':
      return 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
    case 'pending':
      return 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
    case 'suspended':
      return 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
  }
}

function getTypeBadgeClasses(type: PartnerType): string {
  switch (type) {
    case 'hotel':
      return 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
    case 'tour':
      return 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
    case 'transport':
      return 'bg-teal-100 text-teal-700 dark:bg-teal-900/30 dark:text-teal-400'
  }
}

function getStatusIcon(status: PartnerStatus) {
  switch (status) {
    case 'active':
      return <CheckCircle size={14} className="text-green-500" />
    case 'pending':
      return <Clock size={14} className="text-amber-500" />
    case 'suspended':
      return <XCircle size={14} className="text-red-500" />
  }
}

/* ------------------------------------------------------------------ */
/*  Custom Tooltip                                                     */
/* ------------------------------------------------------------------ */

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white dark:bg-secondary-800 p-3 rounded-lg shadow-lg border border-gray-200 dark:border-secondary-700">
      <p className="text-xs font-semibold text-secondary-900 dark:text-white mb-1">{label}</p>
      {payload.map((entry: any, i: number) => (
        <p key={i} className="text-xs" style={{ color: entry.color }}>
          {entry.name}: {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
        </p>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Add Partner Modal                                                  */
/* ------------------------------------------------------------------ */

function AddPartnerModal({
  open,
  onOpenChange,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmit: (data: PartnerFormData) => void
}) {
  const [form, setForm] = useState<PartnerFormData>({
    name: '',
    type: 'hotel',
    email: '',
    phone: '',
    location: '',
    description: '',
    commission_rate: 10,
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    onSubmit(form)
    setForm({ name: '', type: 'hotel', email: '', phone: '', location: '', description: '', commission_rate: 10 })
    onOpenChange(false)
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/50 z-50" />
        <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white dark:bg-secondary-800 rounded-xl shadow-xl max-w-lg w-full p-6 z-50 max-h-[90vh] overflow-y-auto">
          <Dialog.Title className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
            Add New Partner
          </Dialog.Title>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="input-field"
                placeholder="Partner name"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">Type</label>
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as PartnerType })}
                className="input-field"
              >
                <option value="hotel">Hotel</option>
                <option value="tour">Tour Operator</option>
                <option value="transport">Transport Provider</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="input-field"
                  placeholder="email@example.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">Phone</label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="input-field"
                  placeholder="+254 7XX XXX XXX"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">Location</label>
              <input
                type="text"
                required
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="input-field"
                placeholder="City / Region"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">Description</label>
              <textarea
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="input-field min-h-[80px]"
                placeholder="Brief description of the partner..."
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1">
                Commission Rate (%)
              </label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                required
                value={form.commission_rate}
                onChange={(e) => setForm({ ...form, commission_rate: parseFloat(e.target.value) || 0 })}
                className="input-field"
              />
            </div>
            <div className="flex items-center gap-3 pt-2">
              <button type="button" onClick={() => onOpenChange(false)} className="btn-secondary flex-1">
                Cancel
              </button>
              <button type="submit" className="btn-primary flex-1">
                Add Partner
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

/* ------------------------------------------------------------------ */
/*  Partner Detail Expansion                                           */
/* ------------------------------------------------------------------ */

function PartnerDetail({
  partner,
  onApprove,
  onSuspend,
  onUpdateCommission,
}: {
  partner: Partner
  onApprove: (id: string) => void
  onSuspend: (id: string) => void
  onUpdateCommission: (id: string, rate: number) => void
}) {
  const [newCommission, setNewCommission] = useState(partner.commission_rate)
  const performanceData = useMemo(() => generatePerformanceData(), [])

  const bookingHistory = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => ({
        id: `BK-${String(1000 + i).padStart(4, '0')}`,
        guest: `Guest ${i + 1}`,
        date: new Date(Date.now() - i * 7 * 24 * 60 * 60 * 1000).toLocaleDateString(),
        amount: Math.floor(Math.random() * 50000) + 5000,
        status: ['completed', 'confirmed', 'pending'][i % 3],
      })),
    [],
  )

  return (
    <tr>
      <td colSpan={7} className="px-6 py-6 bg-gray-50 dark:bg-secondary-750 border-t border-gray-200 dark:border-secondary-700">
        <div className="space-y-6">
          {/* Contact & Contract Info */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-secondary-900 dark:text-white uppercase tracking-wide">
                Contact Info
              </h4>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <Mail size={14} />
                  <span>{partner.email}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <Phone size={14} />
                  <span>{partner.phone}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <MapPin size={14} />
                  <span>{partner.location}</span>
                </div>
              </div>
            </div>
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-secondary-900 dark:text-white uppercase tracking-wide">
                Contract Details
              </h4>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <Percent size={14} />
                  <span>Commission: {partner.commission_rate}%</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <Calendar size={14} />
                  <span>Start: {partner.contract_start}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <Calendar size={14} />
                  <span>End: {partner.contract_end}</span>
                </div>
              </div>
            </div>
            <div className="space-y-3">
              <h4 className="text-sm font-semibold text-secondary-900 dark:text-white uppercase tracking-wide">
                Performance Metrics
              </h4>
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <Star size={14} className="text-amber-500" />
                  <span>Rating: {partner.rating}/5.0</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <Clock size={14} />
                  <span>Response time: {partner.response_time}</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <XCircle size={14} className="text-red-400" />
                  <span>Cancellation rate: {partner.cancellation_rate}%</span>
                </div>
                <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
                  <DollarSign size={14} className="text-green-500" />
                  <span>Revenue: {formatKES(partner.revenue_generated)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Performance Chart */}
          <div>
            <h4 className="text-sm font-semibold text-secondary-900 dark:text-white uppercase tracking-wide mb-3">
              Monthly Performance
            </h4>
            <ResponsiveContainer width="100%" height={200}>
              <LineChart data={performanceData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Line type="monotone" dataKey="bookings" stroke="#0f766e" strokeWidth={2} name="Bookings" dot={false} />
                <Line type="monotone" dataKey="revenue" stroke="#f59e0b" strokeWidth={2} name="Revenue (KES)" dot={false} yAxisId={0} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Booking History */}
          <div>
            <h4 className="text-sm font-semibold text-secondary-900 dark:text-white uppercase tracking-wide mb-3">
              Recent Bookings
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-100 dark:bg-secondary-700">
                  <tr>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-secondary-600 dark:text-gray-400">ID</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-secondary-600 dark:text-gray-400">Guest</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-secondary-600 dark:text-gray-400">Date</th>
                    <th className="px-4 py-2 text-right text-xs font-semibold text-secondary-600 dark:text-gray-400">Amount</th>
                    <th className="px-4 py-2 text-left text-xs font-semibold text-secondary-600 dark:text-gray-400">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-secondary-700">
                  {bookingHistory.map((b) => (
                    <tr key={b.id}>
                      <td className="px-4 py-2 font-mono text-primary-700 dark:text-primary-400">{b.id}</td>
                      <td className="px-4 py-2 text-secondary-700 dark:text-gray-300">{b.guest}</td>
                      <td className="px-4 py-2 text-secondary-500 dark:text-gray-400">{b.date}</td>
                      <td className="px-4 py-2 text-right font-medium text-secondary-900 dark:text-white">
                        KES {b.amount.toLocaleString()}
                      </td>
                      <td className="px-4 py-2">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                            b.status === 'completed'
                              ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                              : b.status === 'confirmed'
                                ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
                                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                          }`}
                        >
                          {b.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Admin Actions */}
          <div className="flex items-center gap-3 pt-2 border-t border-gray-200 dark:border-secondary-700">
            {partner.status === 'pending' && (
              <button
                onClick={() => onApprove(partner.id)}
                className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors flex items-center gap-2"
              >
                <CheckCircle size={16} />
                Approve Partner
              </button>
            )}
            {partner.status === 'active' && (
              <button
                onClick={() => onSuspend(partner.id)}
                className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium hover:bg-red-700 transition-colors flex items-center gap-2"
              >
                <XCircle size={16} />
                Suspend Partner
              </button>
            )}
            {partner.status === 'suspended' && (
              <button
                onClick={() => onApprove(partner.id)}
                className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors flex items-center gap-2"
              >
                <CheckCircle size={16} />
                Reactivate Partner
              </button>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <label className="text-sm text-secondary-600 dark:text-gray-400">Commission:</label>
              <input
                type="number"
                min="0"
                max="100"
                step="0.1"
                value={newCommission}
                onChange={(e) => setNewCommission(parseFloat(e.target.value) || 0)}
                className="input-field w-24 text-sm py-1"
              />
              <span className="text-sm text-secondary-500 dark:text-gray-400">%</span>
              <button
                onClick={() => onUpdateCommission(partner.id, newCommission)}
                className="px-3 py-1.5 bg-primary-700 text-white rounded-lg text-sm font-medium hover:bg-primary-800 transition-colors"
              >
                Update
              </button>
            </div>
          </div>
        </div>
      </td>
    </tr>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function PartnersPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Use React Query with mock data fallback
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['partners', typeFilter, statusFilter, searchTerm],
    queryFn: () => adminApi.partners({
      status: statusFilter !== 'all' ? statusFilter : undefined,
      type: typeFilter !== 'all' ? typeFilter : undefined,
      search: searchTerm || undefined,
      limit: 50,
    }),
    staleTime: 1000 * 60 * 5,
  })

  const allPartners: Partner[] = useMemo(() => {
    const raw = data?.data
    if (Array.isArray(raw)) return raw
    if (raw?.items && Array.isArray(raw.items)) return raw.items
    return []
  }, [data])

  // Client-side filtering
  const filteredPartners = useMemo(() => {
    let result = [...allPartners]

    if (searchTerm) {
      const term = searchTerm.toLowerCase()
      result = result.filter(
        (p) =>
          p.name.toLowerCase().includes(term) ||
          p.location.toLowerCase().includes(term) ||
          p.email.toLowerCase().includes(term),
      )
    }

    if (typeFilter !== 'all') {
      result = result.filter((p) => p.type === typeFilter)
    }

    if (statusFilter !== 'all') {
      result = result.filter((p) => p.status === statusFilter)
    }

    return result
  }, [allPartners, searchTerm, typeFilter, statusFilter])

  // Stats
  const stats = useMemo(() => {
    const total = allPartners.length
    const active = allPartners.filter((p) => p.status === 'active').length
    const pending = allPartners.filter((p) => p.status === 'pending').length
    const suspended = allPartners.filter((p) => p.status === 'suspended').length
    const totalRevenue = allPartners.reduce((sum, p) => sum + p.revenue_generated, 0)
    const avgRating = allPartners.length > 0
      ? allPartners.reduce((sum, p) => sum + p.rating, 0) / allPartners.length
      : 0
    return { total, active, pending, suspended, totalRevenue, avgRating }
  }, [allPartners])

  // Pending partners for bulk approve
  const pendingSelected = useMemo(
    () => allPartners.filter((p) => selectedIds.has(p.id) && p.status === 'pending'),
    [allPartners, selectedIds],
  )

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  const toggleSelectAllPending = useCallback(() => {
    const pendingIds = filteredPartners.filter((p) => p.status === 'pending').map((p) => p.id)
    setSelectedIds((prev) => {
      const allSelected = pendingIds.every((id) => prev.has(id))
      if (allSelected) {
        const next = new Set(prev)
        pendingIds.forEach((id) => next.delete(id))
        return next
      } else {
        const next = new Set(prev)
        pendingIds.forEach((id) => next.add(id))
        return next
      }
    })
  }, [filteredPartners])

  const handleAddPartner = (_data: PartnerFormData) => {
    // In production, this would call an API
    refetch()
  }

  const handleApprove = (_id: string) => {
    // In production, API call to approve partner
    refetch()
  }

  const handleSuspend = (_id: string) => {
    // In production, API call to suspend partner
    refetch()
  }

  const handleUpdateCommission = (_id: string, _rate: number) => {
    // In production, API call to update commission
    refetch()
  }

  const handleBulkApprove = () => {
    // In production, API calls to approve all selected pending partners
    setSelectedIds(new Set())
    refetch()
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Partners</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage hotels, tour operators, and transport providers
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => refetch()}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500"
            title="Refresh"
          >
            <RefreshCw size={18} />
          </button>
          <button
            onClick={() => setAddModalOpen(true)}
            className="btn-primary flex items-center gap-2"
          >
            <Plus size={18} />
            Add Partner
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <Building2 size={16} className="text-secondary-500" />
            <p className="text-secondary-500 dark:text-gray-400 text-xs font-medium">Total</p>
          </div>
          <p className="text-2xl font-bold text-secondary-900 dark:text-white mt-1">
            {isLoading ? '-' : stats.total}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <CheckCircle size={16} className="text-green-500" />
            <p className="text-green-600 text-xs font-medium">Active</p>
          </div>
          <p className="text-2xl font-bold text-green-600 mt-1">
            {isLoading ? '-' : stats.active}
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
            <XCircle size={16} className="text-red-500" />
            <p className="text-red-600 text-xs font-medium">Suspended</p>
          </div>
          <p className="text-2xl font-bold text-red-600 mt-1">
            {isLoading ? '-' : stats.suspended}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <DollarSign size={16} className="text-primary-700" />
            <p className="text-primary-700 text-xs font-medium">Revenue</p>
          </div>
          <p className="text-2xl font-bold text-primary-700 mt-1">
            {isLoading ? '-' : formatKES(stats.totalRevenue)}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <Star size={16} className="text-amber-500" />
            <p className="text-amber-600 text-xs font-medium">Avg Rating</p>
          </div>
          <p className="text-2xl font-bold text-amber-600 mt-1">
            {isLoading ? '-' : stats.avgRating.toFixed(1)}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">Search</label>
            <div className="relative">
              <Search size={18} className="absolute left-3 top-2.5 text-gray-400" />
              <input
                type="text"
                placeholder="Search partners..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field pl-10"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">Type</label>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">All Types</option>
              <option value="hotel">Hotel</option>
              <option value="tour">Tour Operator</option>
              <option value="transport">Transport Provider</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">Status</label>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bulk Actions */}
      {pendingSelected.length > 0 && (
        <div className="card bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-700">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <CheckSquare size={18} className="text-primary-700" />
              <p className="text-sm font-medium text-primary-700">
                {pendingSelected.length} pending partner{pendingSelected.length !== 1 ? 's' : ''} selected
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleBulkApprove}
                className="px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-medium hover:bg-green-700 transition-colors flex items-center gap-2"
              >
                <CheckCircle size={16} />
                Bulk Approve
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

      {/* Add Partner Modal */}
      <AddPartnerModal open={addModalOpen} onOpenChange={setAddModalOpen} onSubmit={handleAddPartner} />

      {/* Partners Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={32} className="animate-spin text-primary-700" />
            <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading partners...</span>
          </div>
        ) : filteredPartners.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Building2 size={40} className="text-secondary-300 dark:text-secondary-600 mb-3" />
            <p className="text-secondary-500 dark:text-gray-400">No partners found.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <th className="px-4 py-3 text-left">
                    <button onClick={toggleSelectAllPending} className="text-secondary-500 hover:text-secondary-700">
                      {filteredPartners.filter((p) => p.status === 'pending').every((p) => selectedIds.has(p.id)) &&
                      filteredPartners.some((p) => p.status === 'pending') ? (
                        <CheckSquare size={18} className="text-primary-700" />
                      ) : (
                        <Square size={18} />
                      )}
                    </button>
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Partner
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Location
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Rating
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Bookings
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {filteredPartners.map((partner) => {
                  const isExpanded = expandedId === partner.id
                  const isSelected = selectedIds.has(partner.id)
                  return (
                    <PartnerRow
                      key={partner.id}
                      partner={partner}
                      isExpanded={isExpanded}
                      isSelected={isSelected}
                      onToggleExpand={() => setExpandedId(isExpanded ? null : partner.id)}
                      onToggleSelect={() => toggleSelect(partner.id)}
                      onApprove={handleApprove}
                      onSuspend={handleSuspend}
                      onUpdateCommission={handleUpdateCommission}
                    />
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Partner Row (extracted for readability)                             */
/* ------------------------------------------------------------------ */

function PartnerRow({
  partner,
  isExpanded,
  isSelected,
  onToggleExpand,
  onToggleSelect,
  onApprove,
  onSuspend,
  onUpdateCommission,
}: {
  partner: Partner
  isExpanded: boolean
  isSelected: boolean
  onToggleExpand: () => void
  onToggleSelect: () => void
  onApprove: (id: string) => void
  onSuspend: (id: string) => void
  onUpdateCommission: (id: string, rate: number) => void
}) {
  return (
    <>
      <tr
        className={`hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer ${
          isSelected ? 'bg-primary-50 dark:bg-primary-900/10' : ''
        } ${isExpanded ? 'bg-gray-50 dark:bg-secondary-750' : ''}`}
      >
        <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
          <button onClick={onToggleSelect} className="text-secondary-500 hover:text-secondary-700">
            {isSelected ? (
              <CheckSquare size={18} className="text-primary-700" />
            ) : (
              <Square size={18} />
            )}
          </button>
        </td>
        <td className="px-6 py-4" onClick={onToggleExpand}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
              <Building2 size={18} className="text-primary-700" />
            </div>
            <div>
              <p className="font-semibold text-secondary-900 dark:text-white text-sm">{partner.name}</p>
              <p className="text-xs text-secondary-500 dark:text-gray-400">{partner.email}</p>
            </div>
            {isExpanded ? (
              <ChevronUp size={16} className="text-secondary-400 ml-auto" />
            ) : (
              <ChevronDown size={16} className="text-secondary-400 ml-auto" />
            )}
          </div>
        </td>
        <td className="px-6 py-4" onClick={onToggleExpand}>
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getTypeBadgeClasses(partner.type)}`}>
            {partner.type === 'hotel' ? 'Hotel' : partner.type === 'tour' ? 'Tour Operator' : 'Transport'}
          </span>
        </td>
        <td className="px-6 py-4" onClick={onToggleExpand}>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusBadgeClasses(partner.status)}`}>
            {getStatusIcon(partner.status)}
            {partner.status ? partner.status.charAt(0).toUpperCase() + partner.status.slice(1) : 'Unknown'}
          </span>
        </td>
        <td className="px-6 py-4 text-sm text-secondary-600 dark:text-gray-400" onClick={onToggleExpand}>
          <div className="flex items-center gap-1">
            <MapPin size={14} />
            {partner.location}
          </div>
        </td>
        <td className="px-6 py-4 text-right" onClick={onToggleExpand}>
          <div className="flex items-center justify-end gap-1">
            <Star size={14} className="text-amber-500" />
            <span className="text-sm font-medium text-secondary-900 dark:text-white">{partner.rating}</span>
          </div>
        </td>
        <td className="px-6 py-4 text-right" onClick={onToggleExpand}>
          <span className="text-sm font-medium text-secondary-900 dark:text-white">
            {partner.bookings_count}
          </span>
        </td>
      </tr>
      {isExpanded && (
        <PartnerDetail
          partner={partner}
          onApprove={onApprove}
          onSuspend={onSuspend}
          onUpdateCommission={onUpdateCommission}
        />
      )}
    </>
  )
}
