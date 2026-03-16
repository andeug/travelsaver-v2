import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, ChevronDown, MoreHorizontal, Plus } from 'lucide-react'

const mockUsers = [
  {
    id: '1',
    name: 'John Smith',
    email: 'john.smith@example.com',
    status: 'active',
    tier: 'premium',
    joinDate: '2023-01-15',
    bookings: 12,
    spent: '$2,450',
  },
  {
    id: '2',
    name: 'Sarah Johnson',
    email: 'sarah.j@example.com',
    status: 'active',
    tier: 'standard',
    joinDate: '2023-03-22',
    bookings: 8,
    spent: '$1,850',
  },
  {
    id: '3',
    name: 'Michael Chen',
    email: 'mchen@example.com',
    status: 'inactive',
    tier: 'basic',
    joinDate: '2023-06-10',
    bookings: 2,
    spent: '$450',
  },
  {
    id: '4',
    name: 'Emily Davis',
    email: 'emily.davis@example.com',
    status: 'active',
    tier: 'premium',
    joinDate: '2023-02-05',
    bookings: 15,
    spent: '$3,200',
  },
  {
    id: '5',
    name: 'David Wilson',
    email: 'dwilson@example.com',
    status: 'suspended',
    tier: 'standard',
    joinDate: '2023-04-18',
    bookings: 5,
    spent: '$1,100',
  },
  {
    id: '6',
    name: 'Alice Brown',
    email: 'alice.brown@example.com',
    status: 'active',
    tier: 'premium',
    joinDate: '2023-05-25',
    bookings: 20,
    spent: '$4,500',
  },
  {
    id: '7',
    name: 'Bob Martinez',
    email: 'bmartinez@example.com',
    status: 'active',
    tier: 'basic',
    joinDate: '2023-07-12',
    bookings: 3,
    spent: '$650',
  },
  {
    id: '8',
    name: 'Carol White',
    email: 'cwhite@example.com',
    status: 'active',
    tier: 'standard',
    joinDate: '2023-08-30',
    bookings: 9,
    spent: '$2,100',
  },
]

export default function UsersListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [tierFilter, setTierFilter] = useState('all')
  const [pageSize] = useState(10)
  const navigate = useNavigate()

  const filteredUsers = mockUsers.filter((user) => {
    const matchesSearch =
      user.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      user.email.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || user.status === statusFilter
    const matchesTier = tierFilter === 'all' || user.tier === tierFilter

    return matchesSearch && matchesStatus && matchesTier
  })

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
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
              <option value="suspended">Suspended</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Tier
            </label>
            <select
              value={tierFilter}
              onChange={(e) => setTierFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">All Tiers</option>
              <option value="basic">Basic</option>
              <option value="standard">Standard</option>
              <option value="premium">Premium</option>
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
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
                  Tier
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Bookings
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Spent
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
              {filteredUsers.map((user) => (
                <tr
                  key={user.id}
                  className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
                  onClick={() => navigate(`/users/${user.id}`)}
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img
                        src={`https://api.dicebear.com/7.x/avataaars/svg?seed=${user.id}`}
                        alt={user.name}
                        className="w-10 h-10 rounded-full"
                      />
                      <div>
                        <p className="font-semibold text-secondary-900 dark:text-white">
                          {user.name}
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
                        user.status === 'active'
                          ? 'badge-success'
                          : user.status === 'inactive'
                            ? 'badge-info'
                            : 'badge-danger'
                      }`}
                    >
                      {user.status.charAt(0).toUpperCase() + user.status.slice(1)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-secondary-700 dark:text-gray-300 capitalize">
                      {user.tier}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-secondary-900 dark:text-white">
                      {user.bookings}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm font-medium text-secondary-900 dark:text-white">
                      {user.spent}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-secondary-600 dark:text-gray-400">
                      {user.joinDate}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <button className="p-1 hover:bg-gray-100 dark:hover:bg-secondary-600 rounded transition-all">
                      <MoreHorizontal size={18} className="text-secondary-500" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-6 py-4 border-t border-gray-200 dark:border-secondary-700 flex items-center justify-between">
          <p className="text-sm text-secondary-600 dark:text-gray-400">
            Showing {filteredUsers.length} of {mockUsers.length} users
          </p>
          <div className="flex items-center gap-2">
            <button className="px-3 py-2 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all text-sm font-medium">
              Previous
            </button>
            <button className="px-3 py-2 rounded-lg bg-primary-700 text-white hover:bg-primary-800 transition-all text-sm font-medium">
              1
            </button>
            <button className="px-3 py-2 rounded-lg border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all text-sm font-medium">
              Next
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
