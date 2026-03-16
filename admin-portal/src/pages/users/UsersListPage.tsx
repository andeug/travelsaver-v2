import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Search, MoreHorizontal, Plus, Loader2 } from 'lucide-react'
import { usersApi } from '../../services/api'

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

export default function UsersListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [roleFilter, setRoleFilter] = useState('all')
  const [page, setPage] = useState(1)
  const navigate = useNavigate()

  const { data, isLoading, isError } = useQuery({
    queryKey: ['users', searchTerm, statusFilter, roleFilter, page],
    queryFn: () =>
      usersApi.list({
        search: searchTerm || undefined,
        is_active:
          statusFilter === 'active'
            ? true
            : statusFilter === 'inactive'
              ? false
              : undefined,
        role: roleFilter !== 'all' ? roleFilter : undefined,
        skip: (page - 1) * 10,
        limit: 10,
      }),
  })

  const responseData = data?.data
  const users: any[] = Array.isArray(responseData)
    ? responseData
    : responseData?.items ?? responseData?.data ?? []
  const totalCount: number =
    responseData?.total ?? responseData?.count ?? users.length

  const totalPages = Math.max(1, Math.ceil(totalCount / 10))

  const formatRole = (role: string) =>
    role
      .split('_')
      .map((w: string) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')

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
        <button className="btn-primary flex items-center gap-2">
          <Plus size={18} />
          Add User
        </button>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Search
            </label>
            <div className="relative">
              <Search size={18} className="absolute left-3 top-3 text-gray-400" />
              <input
                type="text"
                placeholder="Search by name or email..."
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
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Role
            </label>
            <select
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value)
                setPage(1)
              }}
              className="input-field"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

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
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      User
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Role
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Joined
                    </th>
                    <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-secondary-500 dark:text-gray-400">
                        No users found.
                      </td>
                    </tr>
                  ) : (
                    users.map((user: any) => {
                      const status = user.is_active ? 'active' : 'inactive'
                      const name = `${user.first_name ?? ''} ${user.last_name ?? ''}`.trim() || user.email

                      return (
                        <tr
                          key={user.id}
                          className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
                          onClick={() => navigate(`/users/${user.id}`)}
                        >
                          <td className="px-6 py-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.email}`}
                                alt={name}
                                className="w-10 h-10 rounded-full"
                              />
                              <div>
                                <p className="font-semibold text-secondary-900 dark:text-white">
                                  {name}
                                </p>
                                <p className="text-xs text-secondary-500 dark:text-gray-400">
                                  {user.email}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <span
                              className={`badge text-xs ${
                                status === 'active' ? 'badge-success' : 'badge-info'
                              }`}
                            >
                              {status.charAt(0).toUpperCase() + status.slice(1)}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-sm font-medium text-secondary-700 dark:text-gray-300">
                              {user.role ? formatRole(user.role) : '-'}
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <span className="text-sm text-secondary-600 dark:text-gray-400">
                              {user.created_at
                                ? new Date(user.created_at).toLocaleDateString()
                                : '-'}
                            </span>
                          </td>
                          <td className="px-6 py-4 text-right">
                            <button
                              className="p-1 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <MoreHorizontal size={18} className="text-secondary-500" />
                            </button>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-6 py-4 border-t border-gray-200 dark:border-secondary-700 flex items-center justify-between">
              <p className="text-sm text-secondary-600 dark:text-gray-400">
                Showing {users.length} of {totalCount} users
                {totalPages > 1 && ` (page ${page} of ${totalPages})`}
              </p>
              <div className="flex items-center gap-2">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-2 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <span className="px-3 py-2 rounded-lg bg-primary-700 text-white text-sm font-medium">
                  {page}
                </span>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="px-3 py-2 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
