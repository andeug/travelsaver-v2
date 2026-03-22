import { useState, useMemo, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Search,
  Plus,
  Loader2,
  Download,
  Filter,
  X,
  CheckSquare,
  Square,
  Users,
  UserCheck,
  UserX,
  Shield,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
  Eye,
  Mail,
} from 'lucide-react'
import { usersApi } from '../../services/api'

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const ROLES = [
  { value: 'all', label: 'All Roles' },
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'support_agent', label: 'Support Agent' },
  { value: 'content_manager', label: 'Content Manager' },
  { value: 'data_analyst', label: 'Data Analyst' },
  { value: 'guide_manager', label: 'Guide Manager' },
  { value: 'finance_manager', label: 'Finance Manager' },
  { value: 'user', label: 'User' },
]

const TIERS = [
  { value: 'all', label: 'All Tiers' },
  { value: 'bronze', label: 'Bronze' },
  { value: 'silver', label: 'Silver' },
  { value: 'gold', label: 'Gold' },
  { value: 'platinum', label: 'Platinum' },
]

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatRole(role: string): string {
  return role
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

function downloadCSV(data: any[], filename: string) {
  const headers = ['Name', 'Email', 'Role', 'Status', 'Tier', 'Joined Date']
  const rows = data.map((u) => [
    `${u.first_name ?? ''} ${u.last_name ?? ''}`.trim() || u.email,
    u.email,
    u.role ?? '',
    u.is_active ? 'Active' : 'Inactive',
    u.tier ?? '',
    u.created_at ? new Date(u.created_at).toLocaleDateString() : '',
  ])
  const csv = [headers.join(','), ...rows.map((r) => r.map((v: string) => `"${v}"`).join(','))].join('\n')
  const blob = new Blob([csv], { type: 'text/csv' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

type SortField = 'name' | 'email' | 'role' | 'created_at' | 'status'
type SortDir = 'asc' | 'desc'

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
          currentDir === 'asc' ? <ChevronUp size={14} /> : <ChevronDown size={14} />
        ) : (
          <ArrowUpDown size={12} className="opacity-40" />
        )}
      </div>
    </th>
  )
}

/* ------------------------------------------------------------------ */
/*  Hover Card                                                         */
/* ------------------------------------------------------------------ */

function UserHoverCard({ user, onView }: { user: any; onView: () => void }) {
  const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email
  return (
    <div className="absolute z-30 left-0 top-full mt-1 w-72 bg-white dark:bg-secondary-800 rounded-xl shadow-xl border border-gray-200 dark:border-secondary-700 p-4">
      <div className="flex items-center gap-3 mb-3">
        <img
          src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`}
          alt={name}
          className="w-12 h-12 rounded-full"
        />
        <div>
          <p className="font-semibold text-secondary-900 dark:text-white">{name}</p>
          <p className="text-xs text-secondary-500 dark:text-gray-400">{user.email}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 text-xs mb-3">
        <div>
          <span className="text-secondary-500 dark:text-gray-400">Role:</span>
          <span className="ml-1 font-medium text-secondary-900 dark:text-white">
            {user.role ? formatRole(user.role) : '-'}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <span className="text-secondary-500 dark:text-gray-400">Status:</span>
          <span className={`ml-1 font-medium ${user.is_active ? 'text-green-600' : 'text-red-500'}`}>
            {user.is_active ? 'Active' : 'Inactive'}
          </span>
          {user.is_verified === false && (
            <span className="ml-1 text-amber-500 text-[10px] font-semibold" title="Email not verified">Unverified</span>
          )}
        </div>
        <div>
          <span className="text-secondary-500 dark:text-gray-400">Joined:</span>
          <span className="ml-1 font-medium text-secondary-900 dark:text-white">
            {user.created_at ? new Date(user.created_at).toLocaleDateString() : '-'}
          </span>
        </div>
        <div>
          <span className="text-secondary-500 dark:text-gray-400">Tier:</span>
          <span className="ml-1 font-medium text-secondary-900 dark:text-white capitalize">
            {user.tier ?? '-'}
          </span>
        </div>
      </div>
      <button onClick={onView} className="btn-primary w-full text-sm flex items-center justify-center gap-1">
        <Eye size={14} /> View Full Profile
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function UsersListPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // Filters
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [tierFilter, setTierFilter] = useState('all')
  const [dateJoinedFrom, setDateJoinedFrom] = useState('')
  const [dateJoinedTo, setDateJoinedTo] = useState('')
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)
  const [page, setPage] = useState(1)
  const [pageSize] = useState(15)

  // Sort
  const [sortField, setSortField] = useState<SortField>('created_at')
  const [sortDir, setSortDir] = useState<SortDir>('desc')

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkRole, setBulkRole] = useState('')

  // Hover card
  const [hoveredUserId, setHoveredUserId] = useState<string | null>(null)

  // Query
  const { data, isLoading, isError } = useQuery({
    queryKey: ['users', searchTerm, statusFilter, roleFilter, page, pageSize],
    queryFn: () =>
      usersApi.list({
        search: searchTerm || undefined,
        is_active: statusFilter === 'active' ? true : statusFilter === 'inactive' ? false : undefined,
        role: roleFilter !== 'all' ? roleFilter : undefined,
        skip: (page - 1) * pageSize,
        limit: pageSize,
      }),
  })

  const responseData = data?.data
  const users: any[] = Array.isArray(responseData)
    ? responseData
    : responseData?.items ?? responseData?.data ?? []
  const totalCount: number = responseData?.total ?? responseData?.count ?? users.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  // Client-side filters & sort
  const filteredUsers = useMemo(() => {
    let result = [...users]

    if (tierFilter !== 'all') {
      result = result.filter((u) => u.tier === tierFilter)
    }
    if (dateJoinedFrom) {
      const from = new Date(dateJoinedFrom).getTime()
      result = result.filter((u) => new Date(u.created_at || '').getTime() >= from)
    }
    if (dateJoinedTo) {
      const to = new Date(dateJoinedTo).getTime()
      result = result.filter((u) => new Date(u.created_at || '').getTime() <= to)
    }

    // Sort
    result.sort((a, b) => {
      let valA: any, valB: any
      switch (sortField) {
        case 'name':
          valA = `${a.first_name ?? ''} ${a.last_name ?? ''}`.toLowerCase()
          valB = `${b.first_name ?? ''} ${b.last_name ?? ''}`.toLowerCase()
          break
        case 'email':
          valA = a.email?.toLowerCase() ?? ''
          valB = b.email?.toLowerCase() ?? ''
          break
        case 'role':
          valA = a.role ?? ''
          valB = b.role ?? ''
          break
        case 'status':
          valA = a.is_active ? 1 : 0
          valB = b.is_active ? 1 : 0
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
  }, [users, tierFilter, dateJoinedFrom, dateJoinedTo, sortField, sortDir])

  // Stats
  const stats = useMemo(() => {
    const total = totalCount
    const active = users.filter((u) => u.is_active).length
    const inactive = users.filter((u) => !u.is_active).length
    const admins = users.filter((u) => u.role === 'admin' || u.role === 'super_admin').length
    return { total, active, inactive, admins }
  }, [users, totalCount])

  // Handlers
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

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectAll = () => {
    if (selectedIds.size === filteredUsers.length) {
      setSelectedIds(new Set())
    } else {
      setSelectedIds(new Set(filteredUsers.map((u) => u.id)))
    }
  }

  // Bulk role change mutation
  const bulkRoleMutation = useMutation({
    mutationFn: async ({ ids, role }: { ids: string[]; role: string }) => {
      await Promise.all(ids.map((uid) => usersApi.changeRole(uid, role)))
    },
    onSuccess: () => {
      setSelectedIds(new Set())
      setBulkRole('')
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
  })

  const clearFilters = () => {
    setSearchTerm('')
    setStatusFilter('all')
    setRoleFilter('all')
    setTierFilter('all')
    setDateJoinedFrom('')
    setDateJoinedTo('')
    setPage(1)
  }

  const hasActiveFilters =
    statusFilter !== 'all' ||
    roleFilter !== 'all' ||
    tierFilter !== 'all' ||
    dateJoinedFrom ||
    dateJoinedTo ||
    searchTerm

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Users</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage all registered users on the platform
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadCSV(filteredUsers, `users-export-${new Date().toISOString().slice(0, 10)}.csv`)}
            className="btn-secondary flex items-center gap-2"
          >
            <Download size={18} />
            Export
          </button>
          <button className="btn-primary flex items-center gap-2">
            <Plus size={18} />
            Add User
          </button>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <Users size={16} className="text-secondary-500 dark:text-gray-400" />
            <p className="text-secondary-500 dark:text-gray-400 text-xs font-medium">Total Users</p>
          </div>
          <p className="text-2xl font-bold text-secondary-900 dark:text-white mt-1">
            {isLoading ? '-' : stats.total}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <UserCheck size={16} className="text-green-500" />
            <p className="text-green-600 text-xs font-medium">Active</p>
          </div>
          <p className="text-2xl font-bold text-green-600 mt-1">
            {isLoading ? '-' : stats.active}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <UserX size={16} className="text-red-500" />
            <p className="text-red-600 text-xs font-medium">Inactive</p>
          </div>
          <p className="text-2xl font-bold text-red-600 mt-1">
            {isLoading ? '-' : stats.inactive}
          </p>
        </div>
        <div className="card py-3 px-4">
          <div className="flex items-center gap-2">
            <Shield size={16} className="text-purple-500" />
            <p className="text-purple-600 text-xs font-medium">Admins</p>
          </div>
          <p className="text-2xl font-bold text-purple-600 mt-1">
            {isLoading ? '-' : stats.admins}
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
                placeholder="Search by name or email..."
                value={searchTerm}
                onChange={(e) => { setSearchTerm(e.target.value); setPage(1) }}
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
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
              Role
            </label>
            <select
              value={roleFilter}
              onChange={(e) => { setRoleFilter(e.target.value); setPage(1) }}
              className="input-field"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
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

        {showAdvancedFilters && (
          <div className="mt-4 pt-4 border-t border-gray-200 dark:border-secondary-700 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Tier
              </label>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                className="input-field"
              >
                {TIERS.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Joined From
              </label>
              <div className="relative">
                <Calendar size={16} className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="date"
                  className="input-field pl-10"
                  value={dateJoinedFrom}
                  onChange={(e) => setDateJoinedFrom(e.target.value)}
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-1.5">
                Joined To
              </label>
              <div className="relative">
                <Calendar size={16} className="absolute left-3 top-2.5 text-gray-400" />
                <input
                  type="date"
                  className="input-field pl-10"
                  value={dateJoinedTo}
                  onChange={(e) => setDateJoinedTo(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {hasActiveFilters && (
          <div className="mt-3 flex items-center gap-2 flex-wrap">
            <span className="text-xs text-secondary-500 dark:text-gray-400">Active filters:</span>
            {statusFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Status: {statusFilter}
                <button onClick={() => setStatusFilter('all')}><X size={12} /></button>
              </span>
            )}
            {roleFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Role: {formatRole(roleFilter)}
                <button onClick={() => setRoleFilter('all')}><X size={12} /></button>
              </span>
            )}
            {tierFilter !== 'all' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary-100 dark:bg-primary-900 text-primary-700 text-xs font-medium">
                Tier: {tierFilter}
                <button onClick={() => setTierFilter('all')}><X size={12} /></button>
              </span>
            )}
            <button onClick={clearFilters} className="text-xs text-red-600 hover:text-red-700 font-medium ml-1">
              Clear all
            </button>
          </div>
        )}
      </div>

      {/* Bulk Actions */}
      {selectedIds.size > 0 && (
        <div className="card bg-primary-50 dark:bg-primary-900/20 border border-primary-200 dark:border-primary-700">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <p className="text-sm font-medium text-primary-700">
              {selectedIds.size} user{selectedIds.size !== 1 ? 's' : ''} selected
            </p>
            <div className="flex items-center gap-2">
              <select
                value={bulkRole}
                onChange={(e) => setBulkRole(e.target.value)}
                className="input-field text-sm py-1.5"
              >
                <option value="">Change role to...</option>
                {ROLES.filter((r) => r.value !== 'all').map((r) => (
                  <option key={r.value} value={r.value}>{r.label}</option>
                ))}
              </select>
              <button
                onClick={() => {
                  if (bulkRole) {
                    bulkRoleMutation.mutate({ ids: Array.from(selectedIds), role: bulkRole })
                  }
                }}
                disabled={!bulkRole || bulkRoleMutation.isPending}
                className="px-3 py-1.5 bg-primary-700 text-white rounded-lg text-sm font-medium hover:bg-primary-800 transition-colors disabled:opacity-50"
              >
                {bulkRoleMutation.isPending ? 'Updating...' : 'Apply'}
              </button>
              <button
                onClick={() => {
                  const selected = filteredUsers.filter((u) => selectedIds.has(u.id))
                  downloadCSV(selected, `selected-users-${new Date().toISOString().slice(0, 10)}.csv`)
                }}
                className="px-3 py-1.5 bg-secondary-600 text-white rounded-lg text-sm font-medium hover:bg-secondary-700 transition-colors"
              >
                Export Selected
              </button>
              <button
                onClick={() => setSelectedIds(new Set())}
                className="px-3 py-1.5 text-secondary-600 dark:text-gray-400 text-sm font-medium"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="card overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={32} className="animate-spin text-primary-700" />
            <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading users...</span>
          </div>
        ) : isError ? (
          <div className="flex items-center justify-center py-16">
            <p className="text-red-500">Failed to load users. Please try again.</p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                  <tr>
                    <th className="px-4 py-3 text-left">
                      <button onClick={toggleSelectAll} className="text-secondary-500 hover:text-secondary-700">
                        {selectedIds.size === filteredUsers.length && filteredUsers.length > 0 ? (
                          <CheckSquare size={18} className="text-primary-700" />
                        ) : (
                          <Square size={18} />
                        )}
                      </button>
                    </th>
                    <SortableHeader label="User" field="name" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                    <SortableHeader label="Status" field="status" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                    <SortableHeader label="Role" field="role" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                    <SortableHeader label="Joined" field="created_at" currentField={sortField} currentDir={sortDir} onSort={handleSort} />
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Tier
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center">
                        <Users size={40} className="text-secondary-300 dark:text-secondary-600 mx-auto mb-3" />
                        <p className="text-secondary-500 dark:text-gray-400">No users found.</p>
                        {hasActiveFilters && (
                          <button onClick={clearFilters} className="text-primary-700 text-sm font-medium mt-2">
                            Clear all filters
                          </button>
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user: any) => {
                      const status = user.is_active ? 'active' : 'inactive'
                      const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email
                      const isSelected = selectedIds.has(user.id)
                      const isHovered = hoveredUserId === user.id

                      return (
                        <tr
                          key={user.id}
                          className={`hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer ${
                            isSelected ? 'bg-primary-50 dark:bg-primary-900/10' : ''
                          }`}
                        >
                          <td className="px-4 py-4" onClick={(e) => e.stopPropagation()}>
                            <button onClick={() => toggleSelect(user.id)} className="text-secondary-500 hover:text-secondary-700">
                              {isSelected ? (
                                <CheckSquare size={18} className="text-primary-700" />
                              ) : (
                                <Square size={18} />
                              )}
                            </button>
                          </td>
                          <td
                            className="px-6 py-4 relative"
                            onClick={() => navigate(`/users/${user.id}`)}
                            onMouseEnter={() => setHoveredUserId(user.id)}
                            onMouseLeave={() => setHoveredUserId(null)}
                          >
                            <div className="flex items-center gap-3">
                              <img
                                src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`}
                                alt={name}
                                className="w-10 h-10 rounded-full"
                              />
                              <div>
                                <p className="font-semibold text-secondary-900 dark:text-white">{name}</p>
                                <p className="text-xs text-secondary-500 dark:text-gray-400">{user.email}</p>
                              </div>
                            </div>
                            {isHovered && (
                              <UserHoverCard user={user} onView={() => navigate(`/users/${user.id}`)} />
                            )}
                          </td>
                          <td className="px-6 py-4" onClick={() => navigate(`/users/${user.id}`)}>
                            <span
                              className={`badge text-xs ${status === 'active' ? 'badge-success' : 'badge-danger'}`}
                            >
                              {status.charAt(0).toUpperCase() + status.slice(1)}
                            </span>
                          </td>
                          <td className="px-6 py-4" onClick={() => navigate(`/users/${user.id}`)}>
                            <span className="text-sm font-medium text-secondary-700 dark:text-gray-300">
                              {user.role ? formatRole(user.role) : '-'}
                            </span>
                          </td>
                          <td className="px-6 py-4" onClick={() => navigate(`/users/${user.id}`)}>
                            <span className="text-sm text-secondary-600 dark:text-gray-400">
                              {user.created_at ? new Date(user.created_at).toLocaleDateString() : '-'}
                            </span>
                          </td>
                          <td className="px-6 py-4" onClick={() => navigate(`/users/${user.id}`)}>
                            {user.tier ? (
                              <span className={`text-xs font-medium px-2 py-0.5 rounded-full capitalize ${
                                user.tier === 'platinum'
                                  ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
                                  : user.tier === 'gold'
                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                    : user.tier === 'silver'
                                      ? 'bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-300'
                                      : 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400'
                              }`}>
                                {user.tier}
                              </span>
                            ) : (
                              <span className="text-xs text-secondary-400 dark:text-gray-500">-</span>
                            )}
                          </td>
                          <td className="px-6 py-4 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1 justify-end">
                              <button
                                onClick={() => navigate(`/users/${user.id}`)}
                                className="p-1.5 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all"
                                title="View user"
                              >
                                <Eye size={16} className="text-secondary-500 dark:text-gray-400" />
                              </button>
                              <button
                                onClick={() => {
                                  window.location.href = `mailto:${user.email}`
                                }}
                                className="p-1.5 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all"
                                title="Email user"
                              >
                                <Mail size={16} className="text-secondary-500 dark:text-gray-400" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            <div className="px-6 py-4 border-t border-gray-200 dark:border-secondary-700 flex items-center justify-between">
              <p className="text-sm text-secondary-600 dark:text-gray-400">
                Showing {filteredUsers.length} of {totalCount} users
                {totalPages > 1 && ` (page ${page} of ${totalPages})`}
              </p>
              <div className="flex items-center gap-1">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <ChevronLeft size={18} />
                </button>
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
                          : 'text-secondary-600 hover:bg-gray-100 dark:hover:bg-secondary-700'
                      }`}
                    >
                      {pageNum}
                    </button>
                  )
                })}
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
