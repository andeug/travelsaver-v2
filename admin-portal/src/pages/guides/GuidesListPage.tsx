import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Star,
  MapPin,
  Users,
  Loader2,
  ArrowUpDown,
  CheckCircle,
  XCircle,
  Calendar,
} from 'lucide-react'
import { downloadCSV } from '../../utils/csv'
import { guidesApi } from '../../services/api'

type SortField = 'name' | 'rating' | 'review_count' | 'experience_years' | 'hourly_rate'
type SortDir = 'asc' | 'desc'

const SPECIALIZATION_OPTIONS = [
  'Safari', 'Wildlife', 'Cultural', 'Adventure', 'Food & Culinary',
  'Photography', 'Hiking & Trekking', 'Beach & Marine', 'Historical',
  'Bird Watching', 'Mountain Climbing', 'City Tours', 'Eco-Tourism',
  'Camping', 'Water Sports', 'Luxury Travel', 'Budget Travel',
  'Family Tours', 'Honeymoon', 'Business Travel',
]

const LANGUAGE_OPTIONS = [
  'English', 'Swahili', 'French', 'Spanish', 'Portuguese', 'Arabic',
  'German', 'Italian', 'Mandarin', 'Japanese', 'Kikuyu', 'Luo',
  'Kamba', 'Maa', 'Kalenjin', 'Amharic', 'Zulu', 'Xhosa',
  'Afrikaans', 'Yoruba', 'Hausa', 'Igbo',
]

const EMPTY_GUIDE = {
  first_name: '', last_name: '', email: '', phone: '',
  bio: '', specializations: [] as string[], languages: [] as string[], country: 'Kenya', city: '',
  experience_years: 0, hourly_rate: 0, daily_rate: 0,
}

export default function GuidesListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'pending' | 'suspended'>('all')
  const [sortField, setSortField] = useState<SortField>('rating')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [showAddModal, setShowAddModal] = useState(false)
  const [newGuide, setNewGuide] = useState({ ...EMPTY_GUIDE })
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['guides', searchTerm],
    queryFn: () =>
      guidesApi.list({ search: searchTerm || undefined, limit: 50 }),
  })

  const approveMutation = useMutation({
    mutationFn: (id: string) => guidesApi.update(id, { status: 'active', is_available: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guides'] })
    },
  })

  const suspendMutation = useMutation({
    mutationFn: (id: string) => guidesApi.update(id, { status: 'suspended', is_available: false }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guides'] })
    },
  })

  const createMutation = useMutation({
    mutationFn: (data: any) => guidesApi.create({
      ...data,
      specializations: Array.isArray(data.specializations) ? data.specializations.join(', ') : data.specializations,
      languages: Array.isArray(data.languages) ? data.languages.join(', ') : data.languages,
    }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['guides'] })
      setShowAddModal(false)
      setNewGuide({ ...EMPTY_GUIDE })
    },
  })

  const _rawGuides = data?.data
  const guides: any[] = Array.isArray(_rawGuides) ? _rawGuides : (_rawGuides?.items ?? _rawGuides?.data ?? [])

  // Filter by status
  const filteredGuides = useMemo(() => {
    let result = guides
    if (statusFilter === 'active') {
      result = result.filter((g: any) => g.is_available || g.status === 'active')
    } else if (statusFilter === 'pending') {
      result = result.filter((g: any) => g.status === 'pending')
    } else if (statusFilter === 'suspended') {
      result = result.filter((g: any) => g.status === 'suspended' || g.status === 'inactive')
    }
    return result
  }, [guides, statusFilter])

  // Sort
  const sortedGuides = useMemo(() => {
    return [...filteredGuides].sort((a: any, b: any) => {
      const aVal = a[sortField] ?? 0
      const bVal = b[sortField] ?? 0
      if (typeof aVal === 'string' && typeof bVal === 'string') {
        return sortDir === 'asc' ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal)
      }
      return sortDir === 'asc' ? aVal - bVal : bVal - aVal
    })
  }, [filteredGuides, sortField, sortDir])

  const totalGuides = guides.length
  const avgRating =
    guides.length > 0
      ? (
          guides.reduce((sum: number, g: any) => sum + (g.rating || 0), 0) /
          guides.length
        ).toFixed(2)
      : '0.00'
  const availableCount = guides.filter((g: any) => g.is_available).length
  const pendingCount = guides.filter((g: any) => g.status === 'pending').length

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDir(sortDir === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortDir('desc')
    }
  }

  const SortHeader = ({ field, children }: { field: SortField; children: React.ReactNode }) => (
    <th
      className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase cursor-pointer hover:text-primary-700 select-none"
      onClick={() => handleSort(field)}
    >
      <div className="flex items-center gap-1">
        {children}
        <ArrowUpDown size={14} className={sortField === field ? 'text-primary-700' : 'text-gray-400 dark:text-secondary-500'} />
      </div>
    </th>
  )

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Guides
          </h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage travel guides and local experts on the platform
          </p>
        </div>
        <button onClick={() => setShowAddModal(true)} className="btn-primary flex items-center gap-2">
          <Users className="w-4 h-4" /> Add Guide
        </button>
        <button onClick={() => downloadCSV(sortedGuides, 'guides-export.csv')} className="btn-secondary flex items-center gap-2 text-sm">Export CSV</button>
      </div>

      {/* Search & Filters */}
      <div className="card">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search size={18} className="absolute left-4 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search by name, specialty, or location..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-12 w-full"
            />
          </div>
          <div className="flex gap-2">
            {(['all', 'active', 'pending', 'suspended'] as const).map((status) => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={`px-4 py-2 rounded-lg font-medium text-sm transition-all whitespace-nowrap ${
                  statusFilter === status
                    ? 'bg-primary-700 text-white'
                    : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-secondary-600'
                }`}
              >
                {status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)}
                {status === 'pending' && pendingCount > 0 && (
                  <span className="ml-1.5 bg-red-500 text-white text-xs px-1.5 py-0.5 rounded-full">
                    {pendingCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-secondary-400 text-sm mb-2">Total Guides</p>
              <p className="text-3xl font-bold text-secondary-900 dark:text-white">
                {totalGuides}
              </p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-lg">
              <Users size={20} className="text-blue-600" />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-secondary-400 text-sm mb-2">Avg Rating</p>
              <p className="text-3xl font-bold text-primary-700">{avgRating}</p>
            </div>
            <div className="p-3 bg-yellow-100 dark:bg-yellow-900 rounded-lg">
              <Star size={20} className="text-yellow-600" />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-secondary-400 text-sm mb-2">Available</p>
              <p className="text-3xl font-bold text-green-600">
                {availableCount}
              </p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
              <CheckCircle size={20} className="text-green-600" />
            </div>
          </div>
        </div>
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 dark:text-secondary-400 text-sm mb-2">Pending Approval</p>
              <p className="text-3xl font-bold text-orange-600">
                {pendingCount}
              </p>
            </div>
            <div className="p-3 bg-orange-100 dark:bg-orange-900 rounded-lg">
              <Calendar size={20} className="text-orange-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={32} className="animate-spin text-primary-700" />
          <span className="ml-3 text-secondary-600 dark:text-gray-400">
            Loading guides...
          </span>
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div className="card text-center py-8">
          <p className="text-red-600 dark:text-red-400 font-medium">
            Failed to load guides. Please try again later.
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && sortedGuides.length === 0 && (
        <div className="card text-center py-8">
          <p className="text-secondary-600 dark:text-gray-400">
            No guides found matching your criteria.
          </p>
        </div>
      )}

      {/* Sortable Table View */}
      {!isLoading && !isError && sortedGuides.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Guides ({sortedGuides.length})
            </h3>
            <span className="text-sm text-secondary-500 dark:text-gray-400">
              Click column headers to sort
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <SortHeader field="name">Name</SortHeader>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Location
                  </th>
                  <SortHeader field="rating">Rating</SortHeader>
                  <SortHeader field="review_count">Reviews</SortHeader>
                  <SortHeader field="experience_years">Experience</SortHeader>
                  <SortHeader field="hourly_rate">Rate</SortHeader>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Status
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {sortedGuides.map((guide: any) => {
                  const status = guide.status === 'suspended'
                    ? 'suspended'
                    : guide.status === 'pending'
                      ? 'pending'
                      : guide.is_available
                        ? 'active'
                        : 'inactive'
                  const avatarUrl = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(guide.name)}`

                  return (
                    <tr
                      key={guide.id}
                      className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
                      onClick={() => navigate(`/guides/${guide.id}`)}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={avatarUrl}
                            alt={guide.name}
                            className="w-10 h-10 rounded-full border-2 border-primary-700"
                          />
                          <div>
                            <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                              {guide.name}
                            </p>
                            <p className="text-xs text-secondary-500 dark:text-gray-400">
                              {guide.specialty}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1 text-sm text-secondary-600 dark:text-gray-400">
                          <MapPin size={14} />
                          {guide.location || 'N/A'}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-1">
                          <Star size={14} className="text-yellow-500" />
                          <span className="font-semibold text-sm text-secondary-900 dark:text-white">
                            {guide.rating?.toFixed(1) ?? 'N/A'}
                          </span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-secondary-700 dark:text-gray-300">
                        {guide.review_count ?? 0}
                      </td>
                      <td className="px-6 py-4 text-sm text-secondary-700 dark:text-gray-300">
                        {guide.experience_years ?? 0} yrs
                      </td>
                      <td className="px-6 py-4 text-sm font-semibold text-primary-700">
                        {guide.hourly_rate != null
                          ? `${guide.currency ?? '$'}${guide.hourly_rate}/hr`
                          : 'N/A'}
                      </td>
                      <td className="px-6 py-4">
                        <span
                          className={`badge text-xs ${
                            status === 'active'
                              ? 'badge-success'
                              : status === 'pending'
                                ? 'badge-warning'
                                : status === 'suspended'
                                  ? 'badge-danger'
                                  : 'badge-info'
                          }`}
                        >
                          {status.charAt(0).toUpperCase() + status.slice(1)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                          {(status === 'pending' || status === 'suspended' || status === 'inactive') && (
                            <button
                              onClick={() => approveMutation.mutate(String(guide.id))}
                              disabled={approveMutation.isPending}
                              className="p-1.5 bg-green-100 dark:bg-green-900 rounded-lg hover:bg-green-200 dark:hover:bg-green-800 transition-all"
                              title="Approve"
                            >
                              <CheckCircle size={16} className="text-green-600" />
                            </button>
                          )}
                          {status === 'active' && (
                            <button
                              onClick={() => suspendMutation.mutate(String(guide.id))}
                              disabled={suspendMutation.isPending}
                              className="p-1.5 bg-red-100 dark:bg-red-900 rounded-lg hover:bg-red-200 dark:hover:bg-red-800 transition-all"
                              title="Suspend"
                            >
                              <XCircle size={16} className="text-red-600" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Guide Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold dark:text-white">Add New Guide</h2>
              <button onClick={() => setShowAddModal(false)} className="text-secondary-400 hover:text-secondary-600">
                <XCircle size={24} />
              </button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">First Name *</label>
                  <input className="input-field" value={newGuide.first_name} onChange={(e) => setNewGuide({ ...newGuide, first_name: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Last Name *</label>
                  <input className="input-field" value={newGuide.last_name} onChange={(e) => setNewGuide({ ...newGuide, last_name: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Email *</label>
                <input className="input-field" type="email" value={newGuide.email} onChange={(e) => setNewGuide({ ...newGuide, email: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Phone</label>
                <input className="input-field" value={newGuide.phone} onChange={(e) => setNewGuide({ ...newGuide, phone: e.target.value })} placeholder="+254..." />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Country</label>
                  <input className="input-field" value={newGuide.country} onChange={(e) => setNewGuide({ ...newGuide, country: e.target.value })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">City</label>
                  <input className="input-field" value={newGuide.city} onChange={(e) => setNewGuide({ ...newGuide, city: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Bio</label>
                <textarea className="input-field min-h-[80px]" value={newGuide.bio} onChange={(e) => setNewGuide({ ...newGuide, bio: e.target.value })} />
              </div>
              <div>
                <label className="block text-sm font-medium mb-2 dark:text-gray-300">Specializations *</label>
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border border-gray-200 dark:border-secondary-600 rounded-lg">
                  {SPECIALIZATION_OPTIONS.map((spec) => (
                    <label key={spec} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all ${
                      newGuide.specializations.includes(spec)
                        ? 'bg-primary-100 dark:bg-primary-900 text-primary-700 dark:text-primary-300 ring-1 ring-primary-500'
                        : 'bg-gray-100 dark:bg-secondary-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-secondary-600'
                    }`}>
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={newGuide.specializations.includes(spec)}
                        onChange={(e) => {
                          const updated = e.target.checked
                            ? [...newGuide.specializations, spec]
                            : newGuide.specializations.filter((s: string) => s !== spec)
                          setNewGuide({ ...newGuide, specializations: updated })
                        }}
                      />
                      {spec}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-2 dark:text-gray-300">Languages *</label>
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 border border-gray-200 dark:border-secondary-600 rounded-lg">
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <label key={lang} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all ${
                      newGuide.languages.includes(lang)
                        ? 'bg-teal-100 dark:bg-teal-900 text-teal-700 dark:text-teal-300 ring-1 ring-teal-500'
                        : 'bg-gray-100 dark:bg-secondary-700 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-secondary-600'
                    }`}>
                      <input
                        type="checkbox"
                        className="sr-only"
                        checked={newGuide.languages.includes(lang)}
                        onChange={(e) => {
                          const updated = e.target.checked
                            ? [...newGuide.languages, lang]
                            : newGuide.languages.filter((l: string) => l !== lang)
                          setNewGuide({ ...newGuide, languages: updated })
                        }}
                      />
                      {lang}
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Experience (yrs)</label>
                  <input className="input-field" type="number" value={newGuide.experience_years} onChange={(e) => setNewGuide({ ...newGuide, experience_years: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Hourly Rate</label>
                  <input className="input-field" type="number" value={newGuide.hourly_rate} onChange={(e) => setNewGuide({ ...newGuide, hourly_rate: Number(e.target.value) })} />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Daily Rate</label>
                  <input className="input-field" type="number" value={newGuide.daily_rate} onChange={(e) => setNewGuide({ ...newGuide, daily_rate: Number(e.target.value) })} />
                </div>
              </div>
              {createMutation.isError && (
                <p className="text-red-600 text-sm">Failed to create guide. Please check all fields.</p>
              )}
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowAddModal(false)} className="btn-secondary flex-1">Cancel</button>
                <button
                  onClick={() => createMutation.mutate(newGuide)}
                  disabled={!newGuide.first_name || !newGuide.last_name || !newGuide.email || newGuide.specializations.length === 0 || newGuide.languages.length === 0 || createMutation.isPending}
                  className="btn-primary flex-1 disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Creating...' : 'Create Guide'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
