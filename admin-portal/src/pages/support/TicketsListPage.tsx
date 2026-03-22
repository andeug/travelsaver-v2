import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, AlertCircle, Loader2, Plus } from 'lucide-react'
import { downloadCSV } from '../../utils/csv'
import { supportApi } from '../../services/api'

export default function TicketsListPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [priorityFilter, setPriorityFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showCreate, setShowCreate] = useState(false)
  const [newTicket, setNewTicket] = useState({ subject: '', description: '', priority: 'medium', category: 'general' })
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const createMutation = useMutation({
    mutationFn: (data: any) => supportApi.createTicket(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['tickets'] })
      setShowCreate(false)
      setNewTicket({ subject: '', description: '', priority: 'medium', category: 'general' })
    },
  })

  const { data, isLoading, isError } = useQuery({
    queryKey: ['tickets', priorityFilter, statusFilter, searchTerm],
    queryFn: () =>
      supportApi.tickets({
        priority: priorityFilter !== 'all' ? priorityFilter : undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        search: searchTerm || undefined,
        limit: 20,
      }),
  })

  const rawTickets = data?.data
  const tickets = Array.isArray(rawTickets) ? rawTickets : (rawTickets?.items ?? [])

  const filteredTickets = tickets.filter((ticket: any) => {
    if (!searchTerm) return true
    const term = searchTerm.toLowerCase()
    return (
      ticket.id?.toString().toLowerCase().includes(term) ||
      ticket.subject?.toLowerCase().includes(term) ||
      ticket.user_id?.toString().toLowerCase().includes(term)
    )
  })

  const totalCount = tickets.length
  const openCount = tickets.filter((t: any) => t.status === 'open').length
  const inProgressCount = tickets.filter((t: any) => t.status === 'in_progress').length
  const resolvedCount = tickets.filter((t: any) => t.status === 'resolved').length

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
      case 'urgent':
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
      case 'in_progress':
        return 'badge-warning'
      case 'resolved':
      case 'closed':
        return 'badge-success'
      default:
        return 'badge-info'
    }
  }

  const formatStatus = (status: string) => {
    return status
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return ''
    const date = new Date(dateStr)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60))
    if (diffHours < 1) return 'Just now'
    if (diffHours < 24) return `${diffHours} hours ago`
    const diffDays = Math.floor(diffHours / 24)
    if (diffDays === 1) return '1 day ago'
    return `${diffDays} days ago`
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading tickets...</span>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="flex items-center justify-center h-64">
        <AlertCircle className="w-8 h-8 text-red-500" />
        <span className="ml-3 text-red-600">Failed to load tickets. Please try again.</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Support Tickets</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Manage customer support requests and issues
          </p>
        </div>
        <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
          <Plus size={18} /> Create Ticket
        </button>
        <button onClick={() => downloadCSV(filteredTickets, 'tickets-export.csv', [{key:'id',label:'ID'},{key:'subject',label:'Subject'},{key:'status',label:'Status'},{key:'priority',label:'Priority'},{key:'created_at',label:'Created'}])} className="btn-secondary flex items-center gap-2 text-sm">Export CSV</button>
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
                className="input-field pl-10 dark:bg-gray-700 dark:text-white dark:border-gray-600"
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
              className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
            >
              <option value="all">All Priorities</option>
              <option value="urgent">Urgent</option>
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
              className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
            >
              <option value="all">All Status</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Total Tickets</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">
            {totalCount}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Open</p>
          <p className="text-3xl font-bold text-red-600">
            {openCount}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">In Progress</p>
          <p className="text-3xl font-bold text-amber-600">
            {inProgressCount}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">Resolved</p>
          <p className="text-3xl font-bold text-green-600">
            {resolvedCount}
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
                  Category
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
              {filteredTickets.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-secondary-500 dark:text-gray-400">
                    No tickets found matching your criteria.
                  </td>
                </tr>
              ) : (
                filteredTickets.map((ticket: any) => (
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
                      <p className="text-secondary-700 dark:text-gray-300 text-sm">
                        {ticket.category || '-'}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`badge text-xs ${getPriorityColor(ticket.priority)}`}>
                        {ticket.priority ? ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1) : 'Unknown'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className={`badge text-xs ${getStatusColor(ticket.status)}`}>
                        {ticket.status ? formatStatus(ticket.status) : 'Unknown'}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-secondary-600 dark:text-gray-400">
                        {formatDate(ticket.updated_at || ticket.created_at)}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Ticket Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-secondary-800 rounded-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold dark:text-white mb-4">Create Ticket on Behalf of Customer</h2>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Subject *</label>
                <input className="input-field" value={newTicket.subject} onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })} placeholder="Brief issue description" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Category</label>
                  <select className="input-field" value={newTicket.category} onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })}>
                    {['general','booking','payment','wallet','account','technical'].map(c => <option key={c} value={c}>{c.charAt(0).toUpperCase()+c.slice(1)}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1 dark:text-gray-300">Priority</label>
                  <select className="input-field" value={newTicket.priority} onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}>
                    {['low','medium','high','urgent'].map(p => <option key={p} value={p}>{p.charAt(0).toUpperCase()+p.slice(1)}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium mb-1 dark:text-gray-300">Description *</label>
                <textarea className="input-field min-h-[100px]" value={newTicket.description} onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })} placeholder="Describe the issue in detail..." />
              </div>
              {createMutation.isError && <p className="text-red-500 text-sm">Failed to create ticket.</p>}
              <div className="flex gap-3 pt-2">
                <button onClick={() => setShowCreate(false)} className="btn-secondary flex-1">Cancel</button>
                <button
                  onClick={() => createMutation.mutate(newTicket)}
                  disabled={!newTicket.subject.trim() || !newTicket.description.trim() || createMutation.isPending}
                  className="btn-primary flex-1 disabled:opacity-50"
                >
                  {createMutation.isPending ? 'Creating...' : 'Create Ticket'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
