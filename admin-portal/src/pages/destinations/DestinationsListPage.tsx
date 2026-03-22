import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  MapPin,
  Star,
  Loader2,
  LayoutGrid,
  List,
  ArrowUpDown,
  CheckSquare,
  Eye,
  EyeOff,
  AlertTriangle,
} from 'lucide-react'
import { downloadCSV } from '../../utils/csv'
import { destinationsApi } from '../../services/api'

type SortField = 'name' | 'price_from' | 'rating' | 'review_count'
type SortOrder = 'asc' | 'desc'
type ViewMode = 'grid' | 'list'

export default function DestinationsListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const [sortField, setSortField] = useState<SortField>('name')
  const [sortOrder, setSortOrder] = useState<SortOrder>('asc')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkConfirm, setBulkConfirm] = useState<{ action: boolean } | null>(null)
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [newDest, setNewDest] = useState({ name: '', country: '', description: '', price_from: '', category: 'beach', is_featured: false })
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['destinations', searchTerm],
    queryFn: () =>
      destinationsApi.list({ search: searchTerm || undefined, limit: 50 }),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      destinationsApi.update(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['destinations'] })
    },
  })

  const bulkMutation = useMutation({
    mutationFn: async (active: boolean) => {
      const promises = Array.from(selectedIds).map((id) =>
        destinationsApi.update(id, { is_active: active })
      )
      await Promise.all(promises)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['destinations'] })
      setSelectedIds(new Set())
    },
  })

  const createMutation = useMutation({
    mutationFn: (data: any) => destinationsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['destinations'] })
      setShowCreateModal(false)
      setNewDest({ name: '', country: '', description: '', price_from: '', category: 'beach', is_featured: false })
    },
  })

  const _rawDest = data?.data
  const rawDestinations: any[] = Array.isArray(_rawDest) ? _rawDest : (_rawDest?.items ?? _rawDest?.data ?? [])

  // Sort destinations
  const destinations = [...rawDestinations].sort((a: any, b: any) => {
    let aVal = a[sortField] ?? 0
    let bVal = b[sortField] ?? 0
    if (sortField === 'name') {
      aVal = (aVal as string).toLowerCase()
      bVal = (bVal as string).toLowerCase()
    }
    if (aVal < bVal) return sortOrder === 'asc' ? -1 : 1
    if (aVal > bVal) return sortOrder === 'asc' ? 1 : -1
    return 0
  })

  const totalDestinations = destinations.length
  const avgRating =
    destinations.length > 0
      ? (
          destinations.reduce((sum: number, d: any) => sum + (d.rating || 0), 0) /
          destinations.length
        ).toFixed(2)
      : '0.00'
  const featuredCount = destinations.filter((d: any) => d.is_featured).length
  const activeCount = destinations.filter((d: any) => d.is_active).length

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')
    } else {
      setSortField(field)
      setSortOrder('asc')
    }
  }

  const toggleSelect = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) {
      next.delete(id)
    } else {
      next.add(id)
    }
    setSelectedIds(next)
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === destinations.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(destinations.map((d: any) => d.id)))
    }
  }

  const toggleFeatured = (id: string, currentValue: boolean) => {
    updateMutation.mutate({ id, payload: { is_featured: !currentValue } })
  }

  const handleBulkAction = (active: boolean) => {
    setBulkConfirm({ action: active })
  }

  const confirmBulkAction = () => {
    if (bulkConfirm) {
      bulkMutation.mutate(bulkConfirm.action)
      setBulkConfirm(null)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            Destinations
          </h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage all travel destinations
          </p>
        </div>
        <button className="btn-primary" onClick={() => setShowCreateModal(true)}>Add Destination</button>
        <button onClick={() => downloadCSV(destinations, 'destinations-export.csv')} className="btn-secondary text-sm">Export</button>
      </div>

      {/* Search & Controls */}
      <div className="card">
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={18} className="absolute left-4 top-3 text-gray-400" />
            <input
              type="text"
              placeholder="Search destinations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="input-field pl-12 w-full"
            />
          </div>

          {/* View Toggle */}
          <div className="flex items-center border border-gray-200 dark:border-secondary-700 rounded-lg overflow-hidden">
            <button
              onClick={() => setViewMode('grid')}
              className={`p-2.5 transition-all ${
                viewMode === 'grid'
                  ? 'bg-primary-700 text-white'
                  : 'text-secondary-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-secondary-700'
              }`}
            >
              <LayoutGrid size={18} />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`p-2.5 transition-all ${
                viewMode === 'list'
                  ? 'bg-primary-700 text-white'
                  : 'text-secondary-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-secondary-700'
              }`}
            >
              <List size={18} />
            </button>
          </div>

          {/* Sort */}
          <select
            value={`${sortField}-${sortOrder}`}
            onChange={(e) => {
              const [field, order] = e.target.value.split('-') as [SortField, SortOrder]
              setSortField(field)
              setSortOrder(order)
            }}
            className="input-field w-auto"
          >
            <option value="name-asc">Name A-Z</option>
            <option value="name-desc">Name Z-A</option>
            <option value="price_from-asc">Price: Low to High</option>
            <option value="price_from-desc">Price: High to Low</option>
            <option value="rating-desc">Rating: Highest</option>
            <option value="rating-asc">Rating: Lowest</option>
            <option value="review_count-desc">Most Bookings</option>
            <option value="review_count-asc">Least Bookings</option>
          </select>
        </div>

        {/* Bulk Actions */}
        {selectedIds.size > 0 && (
          <div className="mt-4 flex items-center gap-3 p-3 bg-primary-50 dark:bg-primary-900/20 rounded-lg">
            <CheckSquare size={18} className="text-primary-700" />
            <span className="text-sm font-medium text-secondary-900 dark:text-white">
              {selectedIds.size} selected
            </span>
            <button
              onClick={() => handleBulkAction(true)}
              disabled={bulkMutation.isPending}
              className="btn-secondary text-xs flex items-center gap-1"
            >
              <Eye size={14} />
              Publish
            </button>
            <button
              onClick={() => handleBulkAction(false)}
              disabled={bulkMutation.isPending}
              className="btn-secondary text-xs flex items-center gap-1"
            >
              <EyeOff size={14} />
              Unpublish
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="text-xs text-secondary-500 hover:text-secondary-700 dark:text-gray-400 dark:hover:text-gray-200 ml-auto"
            >
              Clear selection
            </button>
          </div>
        )}

        {/* Bulk operation error */}
        {bulkMutation.isError && (
          <div className="mt-4 flex items-center gap-2 p-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg">
            <AlertTriangle size={16} className="text-red-600 dark:text-red-400" />
            <span className="text-sm text-red-600 dark:text-red-400">
              Bulk operation failed. Some destinations may not have been updated. Please try again.
            </span>
          </div>
        )}
      </div>

      {/* Bulk Action Confirmation Dialog */}
      {bulkConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold text-secondary-900 dark:text-white mb-2">
              Confirm Bulk {bulkConfirm.action ? 'Publish' : 'Unpublish'}
            </h2>
            <p className="text-sm text-secondary-600 dark:text-gray-400 mb-6">
              Are you sure you want to {bulkConfirm.action ? 'publish' : 'unpublish'}{' '}
              {selectedIds.size} destination{selectedIds.size !== 1 ? 's' : ''}? This will update their visibility immediately.
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setBulkConfirm(null)} className="btn-secondary">
                Cancel
              </button>
              <button onClick={confirmBulkAction} className="btn-primary">
                {bulkConfirm.action ? 'Publish' : 'Unpublish'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Total Destinations</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {totalDestinations}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Active</p>
          <p className="text-3xl font-bold text-green-600">{activeCount}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Avg Rating</p>
          <p className="text-3xl font-bold text-primary-700">{avgRating}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Featured</p>
          <p className="text-3xl font-bold text-yellow-600">{featuredCount}</p>
        </div>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-16">
          <Loader2 size={32} className="animate-spin text-primary-700" />
          <span className="ml-3 text-secondary-600 dark:text-gray-400">
            Loading destinations...
          </span>
        </div>
      )}

      {/* Error State */}
      {isError && (
        <div className="card text-center py-8">
          <p className="text-red-600 dark:text-red-400 font-medium">
            Failed to load destinations. Please try again later.
          </p>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && !isError && destinations.length === 0 && (
        <div className="card text-center py-8">
          <p className="text-secondary-600 dark:text-gray-400">
            No destinations found.
          </p>
        </div>
      )}

      {/* Grid View */}
      {!isLoading && !isError && destinations.length > 0 && viewMode === 'grid' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {destinations.map((dest: any) => {
            const imageUrl =
              (dest.images?.[0]?.url || dest.images?.[0]) ||
              'https://picsum.photos/id/110/400/300'

            return (
              <div
                key={dest.id}
                className={`card cursor-pointer hover:shadow-lg transition-all group overflow-hidden ${
                  selectedIds.has(dest.id) ? 'ring-2 ring-primary-700' : ''
                }`}
              >
                {/* Selection checkbox */}
                <div className="flex items-center justify-between mb-3">
                  <label
                    className="flex items-center gap-2 cursor-pointer"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.has(dest.id)}
                      onChange={() => toggleSelect(dest.id)}
                      className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-primary-700"
                    />
                  </label>
                  <div className="flex items-center gap-2">
                    {/* Status indicator */}
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        dest.is_active
                          ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                      }`}
                    >
                      {dest.is_active ? 'Active' : 'Draft'}
                    </span>
                    {/* Featured toggle */}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleFeatured(dest.id, dest.is_featured)
                      }}
                      disabled={updateMutation.isPending}
                      className={`p-1 rounded transition-all ${
                        updateMutation.isPending ? 'opacity-50 cursor-not-allowed' : ''
                      } ${
                        dest.is_featured
                          ? 'text-yellow-500 hover:text-yellow-600'
                          : 'text-gray-300 dark:text-gray-600 hover:text-yellow-400'
                      }`}
                      title={dest.is_featured ? 'Remove from featured' : 'Add to featured'}
                    >
                      <Star size={18} fill={dest.is_featured ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                </div>

                {/* Image */}
                <div
                  onClick={() => navigate(`/destinations/${dest.id}`)}
                  className="relative mb-4 overflow-hidden rounded-lg h-40 bg-gray-200 dark:bg-secondary-700"
                >
                  <img
                    src={imageUrl}
                    alt={dest.name}
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-black/20 group-hover:bg-black/30 transition-colors"></div>
                  {dest.is_featured && (
                    <span className="absolute top-2 right-2 bg-yellow-500 text-white text-xs font-bold px-2 py-1 rounded">
                      Featured
                    </span>
                  )}
                </div>

                {/* Info */}
                <div onClick={() => navigate(`/destinations/${dest.id}`)}>
                  <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
                    {dest.name}
                  </h3>
                  <div className="flex items-center gap-1 text-secondary-600 dark:text-gray-400 text-sm mb-4">
                    <MapPin size={16} />
                    {dest.country}
                  </div>

                  {/* Stats */}
                  <div className="space-y-2 pt-4 border-t border-gray-200 dark:border-secondary-700">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <Star
                          size={16}
                          className="text-yellow-500"
                          fill="currentColor"
                        />
                        <span className="font-semibold text-secondary-900 dark:text-white">
                          {dest.rating?.toFixed(1) ?? 'N/A'}
                        </span>
                        <span className="text-xs text-secondary-500 dark:text-gray-400">
                          ({dest.review_count ?? 0})
                        </span>
                      </div>
                      {dest.price_from != null && (
                        <span className="text-sm font-semibold text-primary-700">
                          {dest.currency ?? '$'}
                          {dest.price_from}/night
                        </span>
                      )}
                    </div>
                    {dest.category && (
                      <span className="text-xs text-secondary-500 dark:text-gray-400">
                        {dest.category}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* List View */}
      {!isLoading && !isError && destinations.length > 0 && viewMode === 'list' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-secondary-700">
                <th className="text-left py-3 px-4">
                  <input
                    type="checkbox"
                    checked={selectedIds.size === destinations.length && destinations.length > 0}
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-primary-700"
                  />
                </th>
                <th className="text-left py-3 px-4">
                  <button
                    onClick={() => toggleSort('name')}
                    className="flex items-center gap-1 font-semibold text-secondary-700 dark:text-gray-300"
                  >
                    Name <ArrowUpDown size={14} />
                  </button>
                </th>
                <th className="text-left py-3 px-4 font-semibold text-secondary-700 dark:text-gray-300">
                  Country
                </th>
                <th className="text-left py-3 px-4">
                  <button
                    onClick={() => toggleSort('price_from')}
                    className="flex items-center gap-1 font-semibold text-secondary-700 dark:text-gray-300"
                  >
                    Price <ArrowUpDown size={14} />
                  </button>
                </th>
                <th className="text-left py-3 px-4">
                  <button
                    onClick={() => toggleSort('rating')}
                    className="flex items-center gap-1 font-semibold text-secondary-700 dark:text-gray-300"
                  >
                    Rating <ArrowUpDown size={14} />
                  </button>
                </th>
                <th className="text-left py-3 px-4">
                  <button
                    onClick={() => toggleSort('review_count')}
                    className="flex items-center gap-1 font-semibold text-secondary-700 dark:text-gray-300"
                  >
                    Reviews <ArrowUpDown size={14} />
                  </button>
                </th>
                <th className="text-left py-3 px-4 font-semibold text-secondary-700 dark:text-gray-300">
                  Status
                </th>
                <th className="text-left py-3 px-4 font-semibold text-secondary-700 dark:text-gray-300">
                  Featured
                </th>
              </tr>
            </thead>
            <tbody>
              {destinations.map((dest: any) => (
                <tr
                  key={dest.id}
                  className={`border-b border-gray-100 dark:border-secondary-700 hover:bg-gray-50 dark:hover:bg-secondary-700/50 ${
                    selectedIds.has(dest.id) ? 'bg-primary-50 dark:bg-primary-900/10' : ''
                  }`}
                >
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      checked={selectedIds.has(dest.id)}
                      onChange={() => toggleSelect(dest.id)}
                      className="w-4 h-4 rounded border-gray-300 dark:border-gray-600 text-primary-700"
                    />
                  </td>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => navigate(`/destinations/${dest.id}`)}
                      className="font-medium text-secondary-900 dark:text-white hover:text-primary-700 transition-colors"
                    >
                      {dest.name}
                    </button>
                  </td>
                  <td className="py-3 px-4 text-secondary-600 dark:text-gray-400">
                    {dest.country}
                  </td>
                  <td className="py-3 px-4 text-secondary-900 dark:text-white">
                    {dest.price_from != null
                      ? `${dest.currency ?? '$'}${dest.price_from}`
                      : 'N/A'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1">
                      <Star size={14} className="text-yellow-500" fill="currentColor" />
                      <span className="text-secondary-900 dark:text-white">
                        {dest.rating?.toFixed(1) ?? 'N/A'}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-secondary-600 dark:text-gray-400">
                    {dest.review_count ?? 0}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                        dest.is_active
                          ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                          : 'bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400'
                      }`}
                    >
                      {dest.is_active ? 'Active' : 'Draft'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      onClick={() => toggleFeatured(dest.id, dest.is_featured)}
                      disabled={updateMutation.isPending}
                      className={`transition-all ${
                        updateMutation.isPending ? 'opacity-50 cursor-not-allowed' : ''
                      } ${
                        dest.is_featured
                          ? 'text-yellow-500 hover:text-yellow-600'
                          : 'text-gray-300 dark:text-gray-600 hover:text-yellow-400'
                      }`}
                    >
                      <Star size={18} fill={dest.is_featured ? 'currentColor' : 'none'} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Destination Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6">
            <div className="flex justify-between items-center mb-6">
              <h2 className="text-xl font-bold dark:text-white">Add Destination</h2>
              <button onClick={() => setShowCreateModal(false)} className="text-secondary-400 hover:text-secondary-600 text-xl">&times;</button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Name *</label>
                <input className="input-field" value={newDest.name} onChange={(e) => setNewDest({ ...newDest, name: e.target.value })} placeholder="e.g. Maasai Mara" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Country *</label>
                <input className="input-field" value={newDest.country} onChange={(e) => setNewDest({ ...newDest, country: e.target.value })} placeholder="e.g. Kenya" />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Description</label>
                <textarea className="input-field min-h-[100px]" value={newDest.description} onChange={(e) => setNewDest({ ...newDest, description: e.target.value })} placeholder="Describe the destination..." />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Price From (KES)</label>
                  <input className="input-field" type="number" value={newDest.price_from} onChange={(e) => setNewDest({ ...newDest, price_from: e.target.value })} placeholder="15000" />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Category</label>
                  <select className="input-field" value={newDest.category} onChange={(e) => setNewDest({ ...newDest, category: e.target.value })}>
                    {['beach', 'mountain', 'safari', 'city', 'cultural', 'adventure', 'island', 'desert', 'forest', 'lake'].map((c) => (
                      <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={newDest.is_featured} onChange={(e) => setNewDest({ ...newDest, is_featured: e.target.checked })} className="w-4 h-4 rounded text-primary-600" />
                <span className="text-sm dark:text-gray-300">Featured Destination</span>
              </label>
              {createMutation.isError && <p className="text-red-500 text-sm">Failed to create. Check required fields.</p>}
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowCreateModal(false)} className="btn-secondary flex-1">Cancel</button>
                <button
                  onClick={() => createMutation.mutate({ ...newDest, price_from: Number(newDest.price_from) || 0 })}
                  disabled={!newDest.name.trim() || !newDest.country.trim() || createMutation.isPending}
                  className="btn-primary flex-1 disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Creating...' : 'Create Destination'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
