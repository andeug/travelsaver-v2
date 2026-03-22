import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Mail, MessageSquare, Loader2, Search, CheckCircle, Clock, Archive, Reply, Download, Send, Bell } from 'lucide-react'
import { interactionsApi, notificationsApi } from '../../services/api'

type Tab = 'subscribers' | 'contacts' | 'broadcast'

const STATUS_COLORS: Record<string, string> = {
  new: 'bg-red-100 text-red-700',
  read: 'bg-blue-100 text-blue-700',
  replied: 'bg-green-100 text-green-700',
  archived: 'bg-gray-100 text-gray-600',
}

export default function InteractionsPage() {
  const [tab, setTab] = useState<Tab>('contacts')
  const [search, setSearch] = useState('')
  const [broadcastTitle, setBroadcastTitle] = useState('')
  const [broadcastMessage, setBroadcastMessage] = useState('')
  const [broadcastSending, setBroadcastSending] = useState(false)
  const [broadcastResult, setBroadcastResult] = useState<string | null>(null)
  const queryClient = useQueryClient()

  const { data: subsData, isLoading: subsLoading } = useQuery({
    queryKey: ['subscribers'],
    queryFn: () => interactionsApi.subscribers({ limit: 100 }),
    enabled: tab === 'subscribers',
  })

  const { data: contactsData, isLoading: contactsLoading } = useQuery({
    queryKey: ['contact-submissions'],
    queryFn: () => interactionsApi.contactSubmissions({ limit: 100 }),
    enabled: tab === 'contacts',
  })

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => interactionsApi.updateContactStatus(id, status),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['contact-submissions'] }),
  })

  const subscribers = subsData?.data?.items || []
  const contacts = contactsData?.data?.items || []

  const filteredContacts = search
    ? contacts.filter((c: any) => c.name?.toLowerCase().includes(search.toLowerCase()) || c.email?.toLowerCase().includes(search.toLowerCase()) || c.subject?.toLowerCase().includes(search.toLowerCase()))
    : contacts

  const filteredSubs = search
    ? subscribers.filter((s: any) => s.email?.toLowerCase().includes(search.toLowerCase()))
    : subscribers

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Customer Interactions</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">Newsletter subscriptions, contact form submissions, and demo requests</p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-4">
        <div className="card py-3 text-center">
          <p className="text-2xl font-bold text-secondary-900 dark:text-white">{contacts.length}</p>
          <p className="text-xs text-secondary-500">Total Contacts</p>
        </div>
        <div className="card py-3 text-center">
          <p className="text-2xl font-bold text-red-600">{contacts.filter((c: any) => c.status === 'new').length}</p>
          <p className="text-xs text-secondary-500">New (Unread)</p>
        </div>
        <div className="card py-3 text-center">
          <p className="text-2xl font-bold text-green-600">{subscribers.length}</p>
          <p className="text-xs text-secondary-500">Subscribers</p>
        </div>
        <div className="card py-3 text-center">
          <p className="text-2xl font-bold text-blue-600">{contacts.filter((c: any) => c.subject === 'demo' || c.subject === 'Demo Request').length}</p>
          <p className="text-xs text-secondary-500">Demo Requests</p>
        </div>
      </div>

      {/* Tabs + Export */}
      <div className="flex gap-2 items-center justify-between">
        <div className="flex gap-2">
        <button onClick={() => setTab('contacts')} className={`px-4 py-2 rounded-lg font-medium text-sm ${tab === 'contacts' ? 'bg-primary-100 text-primary-700 ring-1 ring-primary-500' : 'bg-gray-100 dark:bg-secondary-700 text-gray-600 dark:text-gray-400'}`}>
          <MessageSquare size={16} className="inline mr-2" /> Contact Submissions ({contacts.length})
        </button>
        <button onClick={() => setTab('subscribers')} className={`px-4 py-2 rounded-lg font-medium text-sm ${tab === 'subscribers' ? 'bg-primary-100 text-primary-700 ring-1 ring-primary-500' : 'bg-gray-100 dark:bg-secondary-700 text-gray-600 dark:text-gray-400'}`}>
          <Mail size={16} className="inline mr-2" /> Newsletter ({subscribers.length})
        </button>
        <button onClick={() => setTab('broadcast')} className={`px-4 py-2 rounded-lg font-medium text-sm ${tab === 'broadcast' ? 'bg-primary-100 text-primary-700 ring-1 ring-primary-500' : 'bg-gray-100 dark:bg-secondary-700 text-gray-600 dark:text-gray-400'}`}>
          <Bell size={16} className="inline mr-2" /> Broadcast
        </button>
        </div>
        <button
          onClick={() => {
            const data = tab === 'contacts' ? filteredContacts : filteredSubs
            const headers = tab === 'contacts' ? 'Name,Email,Subject,Status,Date' : 'Email,Source,Active,Date'
            const rows = data.map((r: any) => tab === 'contacts'
              ? `"${r.name}","${r.email}","${r.subject}","${r.status}","${r.created_at || ''}"`
              : `"${r.email}","${r.source}","${r.is_active}","${r.created_at || ''}"`)
            const csv = [headers, ...rows].join('\n')
            const blob = new Blob([csv], { type: 'text/csv' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a'); a.href = url; a.download = `${tab}-export.csv`; a.click()
            URL.revokeObjectURL(url)
          }}
          className="btn-secondary flex items-center gap-2 text-sm"
        >
          <Download size={16} /> Export CSV
        </button>
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-2.5 w-5 h-5 text-gray-400" />
        <input className="input-field pl-10" placeholder="Search..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {/* Contact Submissions */}
      {tab === 'contacts' && (
        contactsLoading ? <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-primary-700" /></div> : (
          <div className="space-y-3">
            {filteredContacts.length === 0 ? (
              <div className="card text-center py-12"><MessageSquare size={40} className="mx-auto text-gray-300 mb-3" /><p className="text-gray-500">No contact submissions yet</p></div>
            ) : filteredContacts.map((c: any) => (
              <div key={c.id} className="card">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="font-bold text-secondary-900 dark:text-white">{c.name}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${STATUS_COLORS[c.status] || STATUS_COLORS.new}`}>{c.status}</span>
                    </div>
                    <p className="text-sm text-secondary-500 mb-1">{c.email} &middot; {c.subject}</p>
                    <p className="text-sm text-secondary-700 dark:text-gray-300">{c.message}</p>
                    <p className="text-xs text-secondary-400 mt-2">{c.created_at ? new Date(c.created_at).toLocaleString() : ''}</p>
                  </div>
                  <div className="flex gap-1 flex-shrink-0 ml-4">
                    {c.status === 'new' && (
                      <button onClick={() => updateStatusMutation.mutate({ id: c.id, status: 'read' })} className="p-1.5 bg-blue-100 rounded-lg hover:bg-blue-200" title="Mark as read"><CheckCircle size={16} className="text-blue-600" /></button>
                    )}
                    {(c.status === 'new' || c.status === 'read') && (
                      <button onClick={() => updateStatusMutation.mutate({ id: c.id, status: 'replied' })} className="p-1.5 bg-green-100 rounded-lg hover:bg-green-200" title="Mark as replied"><Reply size={16} className="text-green-600" /></button>
                    )}
                    <button onClick={() => updateStatusMutation.mutate({ id: c.id, status: 'archived' })} className="p-1.5 bg-gray-100 rounded-lg hover:bg-gray-200" title="Archive"><Archive size={16} className="text-gray-600" /></button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Subscribers */}
      {tab === 'subscribers' && (
        subsLoading ? <div className="flex justify-center py-12"><Loader2 className="w-8 h-8 animate-spin text-primary-700" /></div> : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 dark:bg-secondary-700">
                <tr>
                  <th className="px-4 py-3 text-left font-semibold text-secondary-600">Email</th>
                  <th className="px-4 py-3 text-left font-semibold text-secondary-600">Source</th>
                  <th className="px-4 py-3 text-left font-semibold text-secondary-600">Status</th>
                  <th className="px-4 py-3 text-left font-semibold text-secondary-600">Subscribed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-secondary-700">
                {filteredSubs.length === 0 ? (
                  <tr><td colSpan={4} className="px-4 py-12 text-center text-gray-500">No subscribers yet</td></tr>
                ) : filteredSubs.map((s: any) => (
                  <tr key={s.id} className="hover:bg-gray-50 dark:hover:bg-secondary-700/50">
                    <td className="px-4 py-3 font-medium text-secondary-900 dark:text-white">{s.email}</td>
                    <td className="px-4 py-3 text-secondary-500">{s.source}</td>
                    <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${s.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{s.is_active ? 'Active' : 'Unsubscribed'}</span></td>
                    <td className="px-4 py-3 text-secondary-500 text-xs">{s.created_at ? new Date(s.created_at).toLocaleDateString() : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      )}

      {/* Broadcast */}
      {tab === 'broadcast' && (
        <div className="card max-w-2xl">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-primary-100 dark:bg-primary-900/30 rounded-lg">
              <Bell size={24} className="text-primary-700" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Broadcast Notification</h3>
              <p className="text-sm text-secondary-500">Send a notification to all active users</p>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1 dark:text-gray-300">Title *</label>
              <input className="input-field" value={broadcastTitle} onChange={(e) => setBroadcastTitle(e.target.value)} placeholder="Notification title" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1 dark:text-gray-300">Message *</label>
              <textarea className="input-field min-h-[120px]" value={broadcastMessage} onChange={(e) => setBroadcastMessage(e.target.value)} placeholder="Write your message to all users..." />
            </div>
            {broadcastResult && (
              <div className={`p-3 rounded-lg text-sm ${broadcastResult.includes('error') ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                {broadcastResult}
              </div>
            )}
            <div className="flex gap-3">
              <button
                onClick={() => { setBroadcastTitle(''); setBroadcastMessage(''); setBroadcastResult(null) }}
                className="btn-secondary"
              >
                Clear
              </button>
              <button
                onClick={async () => {
                  if (!broadcastTitle.trim() || !broadcastMessage.trim()) return
                  setBroadcastSending(true)
                  setBroadcastResult(null)
                  try {
                    const res = await notificationsApi.broadcast({
                      title: broadcastTitle,
                      message: broadcastMessage,
                      channels: ['in_app'],
                    })
                    const data = res.data
                    setBroadcastResult(`Broadcast sent! ${data?.sent || 0} delivered, ${data?.failed || 0} failed out of ${data?.recipients || 0} users.`)
                    setBroadcastTitle('')
                    setBroadcastMessage('')
                  } catch (err: any) {
                    setBroadcastResult(`Error: ${err?.response?.data?.detail || err.message || 'Failed to send broadcast'}`)
                  } finally {
                    setBroadcastSending(false)
                  }
                }}
                disabled={!broadcastTitle.trim() || !broadcastMessage.trim() || broadcastSending}
                className="btn-primary flex items-center gap-2 disabled:opacity-50"
              >
                {broadcastSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                {broadcastSending ? 'Sending...' : 'Send Broadcast'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
