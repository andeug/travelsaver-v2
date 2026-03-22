import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Plus, MessageSquare, Clock, CheckCircle, AlertCircle, Send, Loader2,
  ChevronRight, ArrowLeft, XCircle,
} from 'lucide-react'
import { supportApi } from '../services/api'
import { useAuth } from '../contexts/AuthContext'
import { SEOHead } from '../components/shared/SEOHead'

const STATUS_CONFIG: Record<string, { label: string; color: string; icon: any }> = {
  open: { label: 'Open', color: 'bg-red-100 text-red-700', icon: AlertCircle },
  in_progress: { label: 'In Progress', color: 'bg-yellow-100 text-yellow-700', icon: Clock },
  resolved: { label: 'Resolved', color: 'bg-green-100 text-green-700', icon: CheckCircle },
  closed: { label: 'Closed', color: 'bg-gray-100 text-gray-600', icon: XCircle },
}

const PRIORITY_CONFIG: Record<string, string> = {
  low: 'bg-blue-100 text-blue-700',
  medium: 'bg-yellow-100 text-yellow-700',
  high: 'bg-orange-100 text-orange-700',
  urgent: 'bg-red-100 text-red-700',
}

const CATEGORIES = ['general', 'booking', 'payment', 'wallet', 'account', 'technical', 'other']
const PRIORITIES = ['low', 'medium', 'high', 'urgent']

export function MyTicketsPage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null)
  const [showCreateForm, setShowCreateForm] = useState(false)
  const [replyText, setReplyText] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [newTicket, setNewTicket] = useState({ subject: '', description: '', priority: 'medium', category: 'general' })
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null)
  const [attachName, setAttachName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [showEmoji, setShowEmoji] = useState(false)
  const [replyError, setReplyError] = useState<string | null>(null)

  // Fetch tickets
  const { data: ticketsData, isLoading, isError: ticketsError } = useQuery({
    queryKey: ['my-tickets'],
    queryFn: () => supportApi.tickets({ limit: 50 }),
  })

  const tickets = ticketsData?.data?.items || ticketsData?.data || []
  const filteredTickets = statusFilter === 'all' ? tickets : tickets.filter((t: any) => t.status === statusFilter)

  // Fetch selected ticket messages
  const { data: messagesData, isLoading: messagesLoading } = useQuery({
    queryKey: ['ticket-messages', selectedTicketId],
    queryFn: () => supportApi.getMessages(selectedTicketId!),
    enabled: !!selectedTicketId,
  })
  const messages = messagesData?.data?.items || messagesData?.data || []

  // Fetch selected ticket detail
  const { data: ticketDetailData } = useQuery({
    queryKey: ['ticket-detail', selectedTicketId],
    queryFn: () => supportApi.getTicket(selectedTicketId!),
    enabled: !!selectedTicketId,
  })
  const selectedTicket = ticketDetailData?.data

  // Create ticket mutation
  const createMutation = useMutation({
    mutationFn: (data: any) => supportApi.createTicket(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-tickets'] })
      setShowCreateForm(false)
      setNewTicket({ subject: '', description: '', priority: 'medium', category: 'general' })
    },
  })

  // Send reply mutation
  const replyMutation = useMutation({
    mutationFn: (data: { id: string; message: string; attachment_url?: string }) =>
      supportApi.addMessage(data.id, { content: data.message, attachment_url: data.attachment_url }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket-messages', selectedTicketId] })
      setReplyText('')
      setReplyError(null)
    },
    onError: () => {
      setReplyError('Failed to send reply. Please try again.')
    },
  })

  const handleCreateTicket = () => {
    if (!newTicket.subject.trim() || !newTicket.description.trim()) return
    createMutation.mutate(newTicket)
  }

  const handleFileAttach = async () => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = 'image/*,.pdf,.txt'
    input.onchange = async (e: any) => {
      const file = e.target.files?.[0]
      if (!file) return
      setUploading(true)
      try {
        const res = await supportApi.uploadFile(file)
        setAttachmentUrl(res.data.url)
        setAttachName(file.name)
      } catch { /* ignore */ } finally { setUploading(false) }
    }
    input.click()
  }

  const handleSendReply = () => {
    if (!replyText.trim() && !attachmentUrl) return
    if (!selectedTicketId) return
    const payload: any = { id: selectedTicketId, message: replyText.trim() || '(attachment)' }
    if (attachmentUrl) payload.attachment_url = attachmentUrl
    replyMutation.mutate(payload)
    setAttachmentUrl(null)
    setAttachName('')
  }

  const formatDate = (d: string) => {
    if (!d) return ''
    const date = new Date(d)
    const now = new Date()
    const diff = now.getTime() - date.getTime()
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
  }

  // Ticket detail view
  if (selectedTicketId && selectedTicket) {
    const status = STATUS_CONFIG[selectedTicket.status] || STATUS_CONFIG.open
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-gray-900 px-4 py-8">
      <SEOHead title="Support Tickets | TravelSaver" description="View and manage your support tickets and conversations." />
        <div className="max-w-3xl mx-auto">
          <button onClick={() => setSelectedTicketId(null)} className="flex items-center gap-2 text-teal-600 hover:text-teal-700 font-semibold mb-6">
            <ArrowLeft className="w-4 h-4" /> Back to Tickets
          </button>

          {/* Ticket header */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 mb-4">
            <div className="flex items-start justify-between mb-4">
              <div>
                <h2 className="text-xl font-bold dark:text-white">{selectedTicket.subject}</h2>
                <p className="text-sm text-gray-500 mt-1">#{selectedTicket.ticket_number || selectedTicket.id?.slice(0, 8)} &middot; Created {formatDate(selectedTicket.created_at)}</p>
              </div>
              <div className="flex gap-2">
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${status.color}`}>{status.label}</span>
                <span className={`px-3 py-1 rounded-full text-xs font-semibold ${PRIORITY_CONFIG[selectedTicket.priority] || ''}`}>{selectedTicket.priority}</span>
              </div>
            </div>
            <p className="text-gray-700 dark:text-gray-300">{selectedTicket.description}</p>
          </div>

          {/* Conversation */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-6 mb-4">
            <h3 className="text-lg font-bold dark:text-white mb-4">Conversation</h3>
            {messagesLoading ? (
              <div className="flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-teal-600" /></div>
            ) : messages.length === 0 ? (
              <p className="text-center text-gray-500 py-8">No messages yet. Start the conversation below.</p>
            ) : (
              <div className="space-y-4 max-h-96 overflow-y-auto">
                {messages.map((msg: any) => {
                  const isUser = msg.sender_id === user?.id || msg.sender_type === 'user' || msg.role === 'user'
                  return (
                    <div key={msg.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                      <div className={`max-w-[75%] rounded-2xl px-4 py-3 ${
                        isUser
                          ? 'bg-teal-600 text-white rounded-br-sm'
                          : 'bg-gray-100 dark:bg-gray-700 text-gray-900 dark:text-white rounded-bl-sm'
                      }`}>
                        {!isUser && (
                          <p className="text-xs font-semibold mb-1 opacity-70">{msg.sender_name || msg.author || 'Support Agent'}</p>
                        )}
                        <p className="text-sm">{msg.content || msg.message || msg.body}</p>
                        {msg.attachment_url && (
                          <a href={msg.attachment_url} target="_blank" rel="noopener noreferrer" className="block mt-2">
                            {msg.attachment_url.match(/\.(png|jpg|jpeg|gif|webp)/)
                              ? <img src={msg.attachment_url} alt="attachment" className="max-w-48 max-h-32 rounded" />
                              : <span className="text-xs underline">📎 View attachment</span>}
                          </a>
                        )}
                        <p className={`text-xs mt-1 ${isUser ? 'text-teal-200' : 'text-gray-400'}`}>
                          {formatDate(msg.created_at || msg.time)}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {/* Reply box */}
            {replyError && (
              <p className="mt-3 text-red-500 text-sm">{replyError}</p>
            )}
            {selectedTicket.status !== 'closed' && (
              <div className="mt-4 space-y-2">
                {attachmentUrl && (
                  <div className="flex items-center gap-2 p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg text-sm">
                    <span className="text-blue-600">📎 {attachName}</span>
                    <button onClick={() => { setAttachmentUrl(null); setAttachName('') }} className="text-blue-400 hover:text-blue-600">&times;</button>
                  </div>
                )}
                {showEmoji && (
                  <div className="flex flex-wrap gap-1 p-2 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg">
                    {['😀','😂','😍','😎','🤔','👍','👏','❤️','🔥','✅','⭐','🎉','🙏','💯','😊','😢','✈️','🏖️','🌍','💬','⚠️','✨','📎','📸','🎯','💡'].map((e) => (
                      <button key={e} onClick={() => { setReplyText(prev => prev + e); setShowEmoji(false) }} className="text-xl hover:bg-gray-100 dark:hover:bg-gray-700 rounded p-1">{e}</button>
                    ))}
                  </div>
                )}
                <div className="flex gap-2 items-end">
                  <button onClick={handleFileAttach} disabled={uploading} className="p-2 text-gray-500 hover:text-teal-600 transition-colors" title="Attach file">
                    {uploading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span className="text-lg">📎</span>}
                  </button>
                  <button onClick={() => setShowEmoji(!showEmoji)} className="p-2 text-gray-500 hover:text-teal-600 transition-colors" title="Emoji">
                    <span className="text-lg">😀</span>
                  </button>
                  <input
                    className="input-field flex-1"
                    placeholder="Type your reply..."
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && handleSendReply()}
                  />
                  <button
                    onClick={handleSendReply}
                    disabled={(!replyText.trim() && !attachmentUrl) || replyMutation.isPending}
                    className="btn-primary px-4 disabled:opacity-50"
                  >
                    {replyMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}
            {selectedTicket.status === 'closed' && (
              <p className="mt-4 text-center text-sm text-gray-500">This ticket is closed. Open a new ticket if you need further help.</p>
            )}
          </div>
        </div>
      </div>
    )
  }

  // Ticket list view
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 px-4 py-8">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold dark:text-white">My Support Tickets</h1>
            <p className="text-gray-600 dark:text-gray-400 text-sm mt-1">Track and manage your support requests</p>
          </div>
          <button onClick={() => setShowCreateForm(true)} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" /> New Ticket
          </button>
        </div>

        {/* Status filters */}
        <div className="flex gap-2 mb-6 flex-wrap">
          {['all', 'open', 'in_progress', 'resolved', 'closed'].map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                statusFilter === s
                  ? 'bg-teal-600 text-white'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border border-gray-200 dark:border-gray-700 hover:bg-gray-50'
              }`}
            >
              {s === 'all' ? 'All' : s.replace('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
              {s !== 'all' && ` (${tickets.filter((t: any) => t.status === s).length})`}
            </button>
          ))}
        </div>

        {/* Tickets list */}
        {ticketsError ? (
          <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
            <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-3" />
            <p className="text-gray-500 font-medium mb-4">Failed to load tickets</p>
            <button onClick={() => queryClient.invalidateQueries({ queryKey: ['my-tickets'] })} className="btn-primary text-sm">Retry</button>
          </div>
        ) : isLoading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-8 h-8 animate-spin text-teal-600" /></div>
        ) : filteredTickets.length === 0 ? (
          <div className="text-center py-16 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
            <MessageSquare className="w-12 h-12 text-gray-300 mx-auto mb-3" />
            <h3 className="text-lg font-semibold dark:text-white mb-1">
              {statusFilter === 'all' ? 'No support tickets yet' : `No ${statusFilter.replace('_', ' ')} tickets`}
            </h3>
            <p className="text-gray-500 text-sm mb-4">
              {statusFilter === 'all'
                ? 'Need help? Create a ticket and our team will get back to you.'
                : 'Try selecting a different status filter above.'}
            </p>
            <button onClick={() => setShowCreateForm(true)} className="btn-primary text-sm">Create a Ticket</button>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredTickets.map((ticket: any) => {
              const status = STATUS_CONFIG[ticket.status] || STATUS_CONFIG.open
              const StatusIcon = status.icon
              return (
                <motion.div
                  key={ticket.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => setSelectedTicketId(ticket.id)}
                  className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-4 cursor-pointer hover:shadow-md transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <StatusIcon className={`w-4 h-4 ${status.color.includes('red') ? 'text-red-500' : status.color.includes('yellow') ? 'text-yellow-500' : status.color.includes('green') ? 'text-green-500' : 'text-gray-500'}`} />
                        <h3 className="font-semibold dark:text-white truncate">{ticket.subject}</h3>
                      </div>
                      <p className="text-sm text-gray-500 truncate">{ticket.description}</p>
                      <div className="flex items-center gap-3 mt-2">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${status.color}`}>{status.label}</span>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${PRIORITY_CONFIG[ticket.priority] || ''}`}>{ticket.priority}</span>
                        <span className="text-xs text-gray-400">{formatDate(ticket.created_at)}</span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-300 group-hover:text-teal-500 transition-colors flex-shrink-0" />
                  </div>
                </motion.div>
              )
            })}
          </div>
        )}

        {/* Create Ticket Modal */}
        <AnimatePresence>
          {showCreateForm && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
              <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }} className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-lg p-6">
                <div className="flex justify-between items-center mb-6">
                  <h2 className="text-xl font-bold dark:text-white">New Support Ticket</h2>
                  <button onClick={() => setShowCreateForm(false)} className="text-gray-400 hover:text-gray-600"><XCircle /></button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-1 dark:text-gray-300">Subject *</label>
                    <input className="input-field" value={newTicket.subject} onChange={(e) => setNewTicket({ ...newTicket, subject: e.target.value })} placeholder="Brief description of your issue" />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-1 dark:text-gray-300">Category</label>
                      <select className="input-field" value={newTicket.category} onChange={(e) => setNewTicket({ ...newTicket, category: e.target.value })}>
                        {CATEGORIES.map((c) => <option key={c} value={c}>{c.charAt(0).toUpperCase() + c.slice(1)}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1 dark:text-gray-300">Priority</label>
                      <select className="input-field" value={newTicket.priority} onChange={(e) => setNewTicket({ ...newTicket, priority: e.target.value })}>
                        {PRIORITIES.map((p) => <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>)}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="block text-sm font-medium mb-1 dark:text-gray-300">Description *</label>
                    <textarea className="input-field min-h-[120px]" value={newTicket.description} onChange={(e) => setNewTicket({ ...newTicket, description: e.target.value })} placeholder="Describe your issue in detail..." />
                  </div>
                  {createMutation.isError && <p className="text-red-500 text-sm">Failed to create ticket. Please try again.</p>}
                  <div className="flex gap-3">
                    <button onClick={() => setShowCreateForm(false)} className="btn-secondary flex-1">Cancel</button>
                    <button
                      onClick={handleCreateTicket}
                      disabled={!newTicket.subject.trim() || !newTicket.description.trim() || createMutation.isPending}
                      className="btn-primary flex-1 disabled:opacity-50"
                    >
                      {createMutation.isPending ? 'Submitting...' : 'Submit Ticket'}
                    </button>
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}
