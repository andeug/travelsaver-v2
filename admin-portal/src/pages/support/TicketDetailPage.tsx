import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Send, Paperclip, Loader2, AlertCircle } from 'lucide-react'
import { supportApi } from '../../services/api'
import { useAuth } from '../../contexts/AuthContext'

export default function TicketDetailPage() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const [newMessage, setNewMessage] = useState('')
  const [attachmentUrl, setAttachmentUrl] = useState<string | null>(null)
  const [attachmentName, setAttachmentName] = useState('')
  const [uploading, setUploading] = useState(false)
  const [showEmoji, setShowEmoji] = useState(false)

  const {
    data: ticketData,
    isLoading: ticketLoading,
    isError: ticketError,
  } = useQuery({
    queryKey: ['ticket', id],
    queryFn: () => supportApi.getTicket(id!),
    enabled: !!id,
  })

  const {
    data: messagesData,
    isLoading: messagesLoading,
  } = useQuery({
    queryKey: ['ticket-messages', id],
    queryFn: () => supportApi.getMessages(id!),
    enabled: !!id,
  })

  const sendMessageMutation = useMutation({
    mutationFn: (data: { content: string }) => supportApi.addMessage(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket-messages', id] })
      setNewMessage('')
    },
  })

  const updateTicketMutation = useMutation({
    mutationFn: (data: any) => supportApi.updateTicket(id!, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ticket', id] })
      queryClient.invalidateQueries({ queryKey: ['tickets'] })
    },
  })

  const ticket = ticketData?.data
  const _rawMessages = messagesData?.data
  const messages = Array.isArray(_rawMessages) ? _rawMessages : (_rawMessages?.items ?? [])

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
      case 'urgent':
        return 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200'
      case 'medium':
        return 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200'
      default:
        return 'bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200'
      case 'in_progress':
        return 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200'
      case 'resolved':
      case 'closed':
        return 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200'
      default:
        return 'bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200'
    }
  }

  const formatStatus = (status: string) => {
    return status
      .split('_')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ')
  }

  const formatDateTime = (dateStr: string) => {
    if (!dateStr) return ''
    return new Date(dateStr).toLocaleString()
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
        setAttachmentName(file.name)
      } catch {
        alert('Failed to upload file')
      } finally {
        setUploading(false)
      }
    }
    input.click()
  }

  const handleSendMessage = () => {
    if (!newMessage.trim() && !attachmentUrl) return
    const payload: any = { content: newMessage || '(attachment)' }
    if (attachmentUrl) payload.attachment_url = attachmentUrl
    sendMessageMutation.mutate(payload)
    setAttachmentUrl(null)
    setAttachmentName('')
  }

  const handleResolve = () => {
    updateTicketMutation.mutate({ status: 'resolved' })
  }

  const handleClose = () => {
    updateTicketMutation.mutate({ status: 'closed' })
  }

  const handleChangePriority = () => {
    const nextPriority: Record<string, string> = {
      low: 'medium',
      medium: 'high',
      high: 'urgent',
      urgent: 'low',
    }
    if (ticket?.priority) {
      updateTicketMutation.mutate({ priority: nextPriority[ticket.priority] || 'medium' })
    }
  }

  const handleAssignToMe = () => {
    if (user?.id) {
      updateTicketMutation.mutate({ assigned_to: user.id, status: 'in_progress' })
    }
  }

  const handleSetInProgress = () => {
    updateTicketMutation.mutate({ status: 'in_progress' })
  }

  if (ticketLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading ticket...</span>
      </div>
    )
  }

  if (ticketError || !ticket) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-4">
        <div className="flex items-center">
          <AlertCircle className="w-8 h-8 text-red-500" />
          <span className="ml-3 text-red-600">Failed to load ticket details.</span>
        </div>
        <Link to="/support/tickets" className="btn-primary">
          Back to Tickets
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link
          to="/support/tickets"
          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
        >
          <ArrowLeft size={20} />
        </Link>
        <div className="flex-1">
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
            {ticket.subject}
          </h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Ticket {ticket.id}
          </p>
        </div>
        <div className="flex gap-2">
          <span
            className={`px-4 py-2 rounded-lg font-semibold text-sm ${getPriorityColor(
              ticket.priority
            )}`}
          >
            {ticket.priority ? ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1) : 'Unknown'} Priority
          </span>
          <span
            className={`px-4 py-2 rounded-lg font-semibold text-sm ${getStatusColor(
              ticket.status
            )}`}
          >
            {ticket.status ? formatStatus(ticket.status) : 'Unknown'}
          </span>
          {ticket.assigned_to && (
            <span className="px-4 py-2 rounded-lg font-semibold text-sm bg-purple-100 dark:bg-purple-900 text-purple-800 dark:text-purple-200">
              Assigned: {ticket.assigned_to_name || ticket.assigned_to}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Ticket Description */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Description
            </h3>
            <p className="text-secondary-700 dark:text-gray-300">
              {ticket.description || 'No description provided.'}
            </p>
          </div>

          {/* Conversation */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Conversation
            </h3>
            <div className="space-y-4 mb-6 max-h-96 overflow-y-auto">
              {messagesLoading ? (
                <div className="flex items-center justify-center py-8">
                  <Loader2 className="w-6 h-6 animate-spin text-primary-700" />
                  <span className="ml-2 text-secondary-500 dark:text-gray-400">Loading messages...</span>
                </div>
              ) : messages.length === 0 ? (
                <p className="text-center text-secondary-500 dark:text-gray-400 py-8">
                  No messages yet. Start the conversation below.
                </p>
              ) : (
                messages.map((msg: any) => {
                  const isSupport = msg.sender_type === 'agent' || msg.role === 'support' || msg.role === 'admin'
                  return (
                    <div key={msg.id} className={`flex gap-3 ${isSupport ? 'flex-row-reverse' : ''}`}>
                      <div className="w-10 h-10 rounded-full flex-shrink-0 bg-primary-100 dark:bg-primary-900 flex items-center justify-center">
                        <span className="text-sm font-bold text-primary-700">
                          {(msg.author || msg.sender_name || (isSupport ? 'S' : 'C')).charAt(0).toUpperCase()}
                        </span>
                      </div>
                      <div className={isSupport ? 'text-right' : ''}>
                        <div className="flex items-center gap-2 mb-1">
                          <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                            {msg.sender_name || (isSupport ? 'Support Agent' : 'Customer')}
                          </p>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${isSupport ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}>
                            {isSupport ? 'Agent' : 'Customer'}
                          </span>
                        </div>
                        <div
                          className={`inline-block p-4 rounded-lg max-w-xs ${
                            isSupport
                              ? 'bg-primary-100 dark:bg-primary-900 text-primary-900 dark:text-primary-100'
                              : 'bg-gray-100 dark:bg-secondary-700 text-secondary-900 dark:text-gray-100'
                          }`}
                        >
                          <p className="text-sm">{msg.message || msg.content || msg.body}</p>
                          {msg.attachment_url && (
                            <a href={msg.attachment_url} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 underline">
                              <Paperclip size={12} />
                              {msg.attachment_url.includes('.png') || msg.attachment_url.includes('.jpg') || msg.attachment_url.includes('.jpeg') || msg.attachment_url.includes('.gif')
                                ? <img src={msg.attachment_url} alt="attachment" className="max-w-48 max-h-32 rounded mt-1" />
                                : 'View attachment'}
                            </a>
                          )}
                        </div>
                        <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                          {formatDateTime(msg.created_at || msg.time)}
                        </p>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Reply Box */}
            <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
              <div className="space-y-3">
                <textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type your message here..."
                  rows={3}
                  className="input-field dark:bg-gray-700 dark:text-white dark:border-gray-600"
                />
                {/* Attachment preview */}
                {attachmentUrl && (
                  <div className="flex items-center gap-2 p-2 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                    <Paperclip size={14} className="text-blue-600" />
                    <span className="text-sm text-blue-700 dark:text-blue-300 truncate flex-1">{attachmentName}</span>
                    <button onClick={() => { setAttachmentUrl(null); setAttachmentName('') }} className="text-blue-400 hover:text-blue-600">&times;</button>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={handleFileAttach}
                      disabled={uploading}
                      className="flex items-center gap-2 text-secondary-700 dark:text-gray-300 hover:text-secondary-900 dark:hover:text-white transition-colors"
                    >
                      <Paperclip size={18} />
                      <span className="text-sm font-medium">{uploading ? 'Uploading...' : 'Attach'}</span>
                    </button>
                    <div className="relative">
                      <button
                        onClick={() => setShowEmoji(!showEmoji)}
                        className="p-1.5 text-secondary-500 hover:text-secondary-700 dark:text-gray-400 dark:hover:text-white transition-colors text-lg"
                      >
                        😀
                      </button>
                      {showEmoji && (
                        <div className="absolute bottom-full left-0 mb-2 bg-white dark:bg-secondary-800 border border-gray-200 dark:border-secondary-600 rounded-xl shadow-lg p-3 grid grid-cols-8 gap-1 z-10 w-72">
                          {['😀','😂','😍','🥰','😎','🤔','👍','👏','❤️','🔥','✅','⭐','🎉','🙏','💯','😊','😢','😡','🤝','📎','📸','✈️','🏖️','🌍','💬','⚠️','✨','🎯','💡','📱'].map((emoji) => (
                            <button
                              key={emoji}
                              onClick={() => { setNewMessage(prev => prev + emoji); setShowEmoji(false) }}
                              className="text-xl hover:bg-gray-100 dark:hover:bg-secondary-700 rounded p-1 transition-colors"
                            >
                              {emoji}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <button
                    className="btn-primary flex items-center gap-2"
                    onClick={handleSendMessage}
                    disabled={sendMessageMutation.isPending || !newMessage.trim()}
                  >
                    {sendMessageMutation.isPending ? (
                      <Loader2 size={18} className="animate-spin" />
                    ) : (
                      <Send size={18} />
                    )}
                    {sendMessageMutation.isPending ? 'Sending...' : 'Send Reply'}
                  </button>
                </div>
                {sendMessageMutation.isError && (
                  <p className="text-sm text-red-600">Failed to send message. Please try again.</p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Ticket Details */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Ticket Details
            </h3>
            <div className="space-y-4">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Category
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{ticket.category || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  User ID
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{ticket.user_id || '-'}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Created
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {formatDateTime(ticket.created_at)}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Last Updated
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">
                  {formatDateTime(ticket.updated_at)}
                </p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Actions
            </h3>
            <div className="space-y-2">
              <button
                className="btn-primary w-full text-sm"
                onClick={handleAssignToMe}
                disabled={updateTicketMutation.isPending || ticket.assigned_to === user?.id}
              >
                {ticket.assigned_to === user?.id ? 'Assigned to You' : 'Assign to Me'}
              </button>
              {ticket.status === 'open' && (
                <button
                  className="btn-secondary w-full text-sm"
                  onClick={handleSetInProgress}
                  disabled={updateTicketMutation.isPending}
                >
                  Set In Progress
                </button>
              )}
              <button
                className="btn-secondary w-full text-sm"
                onClick={handleResolve}
                disabled={updateTicketMutation.isPending || ticket.status === 'resolved'}
              >
                {updateTicketMutation.isPending ? 'Updating...' : 'Resolve Ticket'}
              </button>
              <button
                className="btn-ghost w-full text-sm border border-gray-300 dark:border-secondary-600"
                onClick={handleChangePriority}
                disabled={updateTicketMutation.isPending}
              >
                Change Priority ({ticket.priority})
              </button>
              <button
                className="btn-ghost w-full border border-red-300 dark:border-red-600 text-red-600 dark:text-red-400 text-sm"
                onClick={handleClose}
                disabled={updateTicketMutation.isPending || ticket.status === 'closed'}
              >
                Close Ticket
              </button>
            </div>
            {updateTicketMutation.isError && (
              <p className="text-sm text-red-600 mt-2">Failed to update ticket.</p>
            )}
          </div>

          {/* Suggested Actions */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Suggested Actions
            </h3>
            <div className="space-y-2">
              <button className="w-full text-left p-3 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all text-sm">
                <p className="font-semibold text-secondary-900 dark:text-white">Refund Payment</p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                  Process immediate refund
                </p>
              </button>
              <button className="w-full text-left p-3 border border-gray-200 dark:border-secondary-700 rounded-lg hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all text-sm">
                <p className="font-semibold text-secondary-900 dark:text-white">
                  Send Compensation
                </p>
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                  Send $50 credit
                </p>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
