import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, AlertCircle, Clock } from 'lucide-react'

const mockTickets = [
  {
    id: 'TK001',
    user: 'Alice Brown',
    subject: 'Payment failed on booking',
    priority: 'high',
    status: 'open',
    category: 'Billing',
    created: '2024-03-10',
    lastUpdated: '2 hours ago',
  },
  {
    id: 'TK002',
    user: 'Bob Martinez',
    subject: 'Unable to modify booking',
    priority: 'medium',
    status: 'in-progress',
    category: 'Technical',
    created: '2024-03-09',
    lastUpdated: '4 hours ago',
  },
  {
    id: 'TK003',
    user: 'Carol White',
    subject: 'Refund request for cancelled trip',
    priority: 'high',
    status: 'open',
    category: 'Refund',
    created: '2024-03-09',
    lastUpdated: '6 hours ago',
  },
  {
    id: 'TK004',
    user: 'Dan Kim',
    subject: 'Account password reset',
    priority: 'low',
    status: 'resolved',
    category: 'Account',
    created: '2024-03-08',
    lastUpdated: '1 day ago',
  },
  {
    id: 'TK005',
    user: 'Eve Taylor',
    subject: 'Question about travel guide',
    priority: 'low',
    status: 'open',
    category: 'General',
    created: '2024-03-08',
    lastUpdated: '2 days ago',
  },
]

export default function TicketsListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const navigate = useNavigate()

  const filteredTickets = mockTickets.filter((ticket) => {
    const matchesSearch =
      ticket.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      ticket.user.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesPriority = priorityFilter === 'all' || ticket.priority === priorityFilter
    const matchesStatus = statusFilter === 'all' || ticket.status === statusFilter

    return matchesSearch && matchesPriority && matchesStatus
  })

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
        return 'badge-danger'
      case 'medium':
        return 'badge-warning'
      default:
        return 'badge-info'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'badge-danger'
      case 'in-progress':
        return 'badge-warning'
      default:
        return 'badge-success'
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Support Tickets</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Manage customer support requests and issues
        </p>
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
                placeholder="Search by ticket ID, subject, or user..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="input-field pl-10"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-secondary-700 dark:text-gray-300 mb-2">
              Priority
            </label>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="input-field"
            >
              <option value="all">All Priorities</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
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
              <option value="open">Open</option>
              <option value="in-progress">In Progress</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Tickets</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {mockTickets.length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Open</p>
          <p className="text-3xl font-bold text-red-600">
            {mockTickets.filter((t) => t.status === 'open').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">In Progress</p>
          <p className="text-3xl font-bold text-amber-600">
            {mockTickets.filter((t) => t.status === 'in-progress').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Resolved</p>
          <p className="text-3xl font-bold text-green-600">
            {mockTickets.filter((t) => t.status === 'resolved').length}
          </p>
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Subject
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  User
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Priority
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">
                  Last Updated
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
              {filteredTickets.map((ticket) => (
                <tr
                  key={ticket.id}
                  className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all cursor-pointer"
                  onClick={() => navigate(`/support/tickets/${ticket.id}`)}
                >
                  <td className="px-6 py-4">
                    <span className="font-semibold text-secondary-900 dark:text-white text-sm">
                      {ticket.id}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                      {ticket.subject}
                    </p>
                  </td>
                  <td className="px-6 py-4">
                    <p className="text-secondary-700 dark:text-gray-300 text-sm">{ticket.user}</p>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`badge text-xs ${getPriorityColor(ticket.priority)}`}>
                      {ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`badge text-xs ${getStatusColor(ticket.status)}`}>
                      {ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1)}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="text-sm text-secondary-600 dark:text-gray-400">
                      {ticket.lastUpdated}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
