import { useState, useEffect, useRef, useCallback } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  MessageSquare,
  Send,
  Loader2,
  Check,
  X,
  Clock,
  Users,
  MessageCircle,
  Bell,
  BellOff,
  AlertCircle,
  Star,
  Mail,
  CreditCard,
  Ticket,
  Zap,
} from 'lucide-react'
import { supportApi } from '../../services/api'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface ChatSession {
  id: string
  user_id?: string
  user_name?: string
  user_email?: string
  user_tier?: string
  status: 'waiting' | 'active' | 'closed'
  created_at?: string
  updated_at?: string
  closed_at?: string
  assigned_to?: string
  subject?: string
  last_message?: string
  unread_count?: number
  active_bookings?: number
  open_tickets?: number
  metadata?: Record<string, unknown>
}

interface ChatMessage {
  id: string
  session_id?: string
  sender_id?: string
  sender_name?: string
  content: string
  message_type?: string
  created_at?: string
}

type StatusFilter = 'all' | 'waiting' | 'active' | 'closed'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const QUICK_RESPONSES = [
  "I'll look into this right away.",
  'Can you provide more details?',
  'Your issue has been resolved.',
  'Let me transfer you to a specialist.',
  'Thank you for your patience.',
  'Is there anything else I can help with?',
  'I understand your concern. Let me check on that.',
  'Could you please share your booking reference?',
]

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const extractSessions = (data: unknown): ChatSession[] => {
  const raw = (data as Record<string, unknown>)?.data
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === 'object' && 'items' in raw) return (raw as Record<string, unknown>).items as ChatSession[]
  return []
}

const extractMessages = (data: unknown): ChatMessage[] => {
  const raw = (data as Record<string, unknown>)?.data
  if (Array.isArray(raw)) return raw
  if (raw && typeof raw === 'object' && 'items' in raw) return (raw as Record<string, unknown>).items as ChatMessage[]
  return []
}

const formatTime = (dateStr?: string) => {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

const formatDate = (dateStr?: string) => {
  if (!dateStr) return ''
  return new Date(dateStr).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

const getSessionDuration = (session: ChatSession): string => {
  const start = session.created_at ? new Date(session.created_at).getTime() : Date.now()
  const end = session.closed_at ? new Date(session.closed_at).getTime() : Date.now()
  const diffMs = end - start
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'Just started'
  if (mins < 60) return `${mins}m`
  const hrs = Math.floor(mins / 60)
  return `${hrs}h ${mins % 60}m`
}

const getUserInitial = (session: ChatSession) =>
  (session.user_name || session.user_email || 'U')[0].toUpperCase()

const getUserDisplayName = (session: ChatSession) =>
  session.user_name || session.user_email || 'Unknown User'

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function LiveChatPage() {
  const queryClient = useQueryClient()

  // State
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)
  const [newMessage, setNewMessage] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [notificationsEnabled, setNotificationsEnabled] = useState(true)
  const [showCloseConfirm, setShowCloseConfirm] = useState(false)
  const [showInfoPanel, setShowInfoPanel] = useState(true)
  const [showQuickResponses, setShowQuickResponses] = useState(false)
  const [showRatingRequest, setShowRatingRequest] = useState(false)
  const [hasNewNotification, setHasNewNotification] = useState(false)
  const [typingIndicator, setTypingIndicator] = useState(false)

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const prevWaitingCountRef = useRef<number>(0)
  const prevMessageCountRef = useRef<number>(0)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  // ---------------------------------------------------------------------------
  // Data fetching
  // ---------------------------------------------------------------------------

  const { data: sessionsData, isLoading: sessionsLoading } = useQuery({
    queryKey: ['chat-sessions'],
    queryFn: () => supportApi.chatSessions({ limit: 100 }),
    refetchInterval: 10000,
  })

  const sessions = extractSessions(sessionsData)
  const waitingSessions = sessions.filter((s) => s.status === 'waiting')
  const activeSessions = sessions.filter((s) => s.status === 'active')
  const closedSessions = sessions.filter((s) => s.status === 'closed')

  const filteredSessions =
    statusFilter === 'all'
      ? sessions
      : sessions.filter((s) => s.status === statusFilter)

  const { data: messagesData, isLoading: messagesLoading } = useQuery({
    queryKey: ['chat-messages', selectedSessionId],
    queryFn: async () => {
      if (selectedSessionId) {
        return supportApi.getChatMessages(selectedSessionId)
      }
      return { data: [] }
    },
    enabled: !!selectedSessionId,
    refetchInterval: 3000,
  })

  const messages = extractMessages(messagesData)
  const selectedSession = sessions.find((s) => s.id === selectedSessionId) || null

  // ---------------------------------------------------------------------------
  // Notifications: new waiting chats (visual bell)
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const currentWaiting = waitingSessions.length
    if (currentWaiting > prevWaitingCountRef.current && prevWaitingCountRef.current > 0) {
      if (notificationsEnabled) {
        setHasNewNotification(true)
      }
    }
    prevWaitingCountRef.current = currentWaiting
  }, [waitingSessions.length, notificationsEnabled])

  // ---------------------------------------------------------------------------
  // Simulate typing indicator
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const count = messages.length
    if (count > prevMessageCountRef.current && prevMessageCountRef.current > 0) {
      const lastMsg = messages[messages.length - 1]
      if (selectedSession && lastMsg && lastMsg.sender_id === selectedSession.user_id) {
        if (notificationsEnabled) {
          setHasNewNotification(true)
        }
      }
    }
    prevMessageCountRef.current = count
  }, [messages.length, selectedSession, notificationsEnabled])

  // Simulate typing when user is active
  useEffect(() => {
    if (!selectedSession || selectedSession.status !== 'active') {
      setTypingIndicator(false)
      return
    }
    // Random typing simulation every 15-25 seconds
    const interval = setInterval(() => {
      setTypingIndicator(true)
      setTimeout(() => setTypingIndicator(false), 3000)
    }, 20000)
    return () => clearInterval(interval)
  }, [selectedSession])

  // ---------------------------------------------------------------------------
  // Auto-scroll messages
  // ---------------------------------------------------------------------------

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages.length, typingIndicator])

  // ---------------------------------------------------------------------------
  // Mutations
  // ---------------------------------------------------------------------------

  const sendMessageMutation = useMutation({
    mutationFn: (content: string) =>
      supportApi.sendChatMessage(selectedSessionId!, { content, message_type: 'text' }),
    onSuccess: () => {
      setNewMessage('')
      queryClient.invalidateQueries({ queryKey: ['chat-messages', selectedSessionId] })
      inputRef.current?.focus()
    },
  })

  const closeChatMutation = useMutation({
    mutationFn: (id: string) => supportApi.closeChatSession(id),
    onSuccess: () => {
      setShowCloseConfirm(false)
      setShowRatingRequest(false)
      setSelectedSessionId(null)
      queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
    },
  })

  const releaseChatMutation = useMutation({
    mutationFn: (id: string) => supportApi.releaseChatSession(id),
    onSuccess: () => {
      setShowCloseConfirm(false)
      setSelectedSessionId(null)
      queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
    },
  })

  // ---------------------------------------------------------------------------
  // Handlers
  // ---------------------------------------------------------------------------

  const handleSend = useCallback(() => {
    if (!newMessage.trim() || !selectedSessionId) return
    sendMessageMutation.mutate(newMessage.trim())
  }, [newMessage, selectedSessionId, sendMessageMutation])

  const handleQuickResponse = useCallback(
    (response: string) => {
      if (!selectedSessionId) return
      sendMessageMutation.mutate(response)
      setShowQuickResponses(false)
    },
    [selectedSessionId, sendMessageMutation]
  )

  const handleAcceptChat = useCallback(
    async (session: ChatSession) => {
      try {
        await supportApi.acceptChatSession(session.id)
        await supportApi.sendChatMessage(session.id, {
          content: 'A support agent has joined the chat. How can I help you today?',
          message_type: 'text',
        })
        queryClient.invalidateQueries({ queryKey: ['chat-sessions'] })
        setSelectedSessionId(session.id)
        setStatusFilter('active')
      } catch {
        // Sessions will refresh
      }
    },
    [queryClient]
  )

  const handleCloseChat = useCallback(() => {
    if (!selectedSessionId) return
    closeChatMutation.mutate(selectedSessionId)
  }, [selectedSessionId, closeChatMutation])

  const handleEndWithRating = useCallback(() => {
    if (!selectedSessionId) return
    // Send rating request message then close
    supportApi
      .sendChatMessage(selectedSessionId, {
        content: 'Thank you for contacting us! Please rate your experience on a scale of 1-5 stars.',
        message_type: 'system',
      })
      .then(() => {
        setShowRatingRequest(false)
        closeChatMutation.mutate(selectedSessionId)
      })
      .catch(() => {
        // Fallback: just close
        closeChatMutation.mutate(selectedSessionId)
      })
  }, [selectedSessionId, closeChatMutation])

  const handleReleaseChat = useCallback(() => {
    if (!selectedSessionId) return
    releaseChatMutation.mutate(selectedSessionId)
  }, [selectedSessionId, releaseChatMutation])

  const handleSelectSession = useCallback((id: string) => {
    setSelectedSessionId(id)
    setShowCloseConfirm(false)
    setShowRatingRequest(false)
    prevMessageCountRef.current = 0
  }, [])

  // ---------------------------------------------------------------------------
  // Render helpers
  // ---------------------------------------------------------------------------

  const renderStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string; label: string }> = {
      waiting: { bg: 'bg-yellow-100 dark:bg-yellow-900/30', text: 'text-yellow-700 dark:text-yellow-400', label: 'Waiting' },
      active: { bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-700 dark:text-green-400', label: 'Active' },
      closed: { bg: 'bg-gray-100 dark:bg-gray-700', text: 'text-gray-600 dark:text-gray-400', label: 'Closed' },
    }
    const c = config[status] || config.closed
    return (
      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${c.bg} ${c.text}`}>
        {c.label}
      </span>
    )
  }

  const renderSessionCard = (session: ChatSession) => {
    const isSelected = selectedSessionId === session.id
    const unread = session.unread_count || 0
    return (
      <div
        key={session.id}
        onClick={() => handleSelectSession(session.id)}
        className={`p-3 rounded-lg cursor-pointer transition-all border ${
          isSelected
            ? 'bg-primary-50 dark:bg-primary-900/30 border-primary-300 dark:border-primary-700'
            : 'border-transparent hover:bg-gray-50 dark:hover:bg-secondary-700/50'
        }`}
      >
        <div className="flex items-start gap-3">
          <div className="relative flex-shrink-0">
            <div className="w-10 h-10 rounded-full bg-primary-200 dark:bg-primary-800 flex items-center justify-center font-semibold text-sm text-primary-700 dark:text-primary-200">
              {getUserInitial(session)}
            </div>
            {session.status !== 'closed' && (
              <div
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-secondary-800 ${
                  session.status === 'active' ? 'bg-green-500' : 'bg-yellow-500 animate-pulse'
                }`}
              />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-sm text-secondary-900 dark:text-white truncate">
                {getUserDisplayName(session)}
              </p>
              <span className="text-xs text-secondary-400 dark:text-gray-500 flex-shrink-0 ml-2">
                {formatTime(session.updated_at || session.created_at)}
              </span>
            </div>
            <p className="text-xs text-secondary-500 dark:text-gray-400 truncate mt-0.5">
              {session.last_message || session.subject || 'No messages yet'}
            </p>
            <div className="flex items-center justify-between mt-1.5">
              {renderStatusBadge(session.status)}
              {unread > 0 && (
                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold bg-red-500 text-white">
                  {unread}
                </span>
              )}
            </div>
          </div>
        </div>
        {session.status === 'waiting' && (
          <div className="mt-2 pl-13">
            <button
              onClick={(e) => {
                e.stopPropagation()
                handleAcceptChat(session)
              }}
              className="w-full text-xs font-medium py-1.5 px-3 rounded-md bg-green-600 hover:bg-green-700 text-white transition-colors flex items-center justify-center gap-1.5"
            >
              <Check size={14} />
              Accept Chat
            </button>
          </div>
        )}
      </div>
    )
  }

  // ---------------------------------------------------------------------------
  // JSX
  // ---------------------------------------------------------------------------

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Live Chat</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Monitor and manage live customer support chats
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              setNotificationsEnabled(!notificationsEnabled)
              setHasNewNotification(false)
            }}
            className={`relative p-2 rounded-lg transition-all ${
              hasNewNotification && notificationsEnabled
                ? 'bg-red-50 dark:bg-red-900/20'
                : 'hover:bg-gray-100 dark:hover:bg-secondary-700'
            }`}
            title={notificationsEnabled ? 'Mute notifications' : 'Enable notifications'}
          >
            {notificationsEnabled ? (
              <Bell
                size={20}
                className={`${
                  hasNewNotification
                    ? 'text-red-500 animate-bounce'
                    : 'text-secondary-700 dark:text-gray-300'
                }`}
              />
            ) : (
              <BellOff size={20} className="text-secondary-400 dark:text-gray-500" />
            )}
            {hasNewNotification && notificationsEnabled && (
              <span className="absolute -top-0.5 -right-0.5 w-3 h-3 bg-red-500 rounded-full border-2 border-white dark:border-secondary-800" />
            )}
          </button>
          <div className="flex items-center gap-2 text-sm text-secondary-600 dark:text-gray-400">
            <Users size={16} />
            <span>{activeSessions.length} active</span>
            <span className="text-secondary-300 dark:text-secondary-600">|</span>
            <Clock size={16} />
            <span>{waitingSessions.length} waiting</span>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6" style={{ height: 'calc(100vh - 220px)', minHeight: '500px' }}>
        {/* Left Panel: Session List */}
        <div className="lg:col-span-3 card overflow-hidden flex flex-col p-0">
          {/* Status Filters */}
          <div className="flex border-b border-gray-200 dark:border-secondary-700">
            {(
              [
                { key: 'all' as StatusFilter, label: 'All', count: sessions.length },
                { key: 'waiting' as StatusFilter, label: 'Waiting', count: waitingSessions.length },
                { key: 'active' as StatusFilter, label: 'Active', count: activeSessions.length },
                { key: 'closed' as StatusFilter, label: 'Closed', count: closedSessions.length },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setStatusFilter(tab.key)}
                className={`flex-1 py-3 text-xs font-medium transition-colors relative ${
                  statusFilter === tab.key
                    ? 'text-primary-700 dark:text-primary-400 border-b-2 border-primary-700 dark:border-primary-400'
                    : 'text-secondary-500 dark:text-gray-400 hover:text-secondary-700 dark:hover:text-gray-300'
                }`}
              >
                <span className="flex items-center justify-center gap-1">
                  {tab.label}
                  {tab.count > 0 && (
                    <span
                      className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold ${
                        tab.key === 'waiting' && tab.count > 0
                          ? 'bg-red-500 text-white animate-pulse'
                          : 'bg-secondary-200 dark:bg-secondary-600 text-secondary-700 dark:text-gray-300'
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>

          {/* Session List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {sessionsLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 size={24} className="animate-spin text-primary-700" />
              </div>
            ) : filteredSessions.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-secondary-400 dark:text-gray-500">
                <MessageCircle size={32} className="mb-2 opacity-50" />
                <p className="text-sm">No chat sessions</p>
              </div>
            ) : (
              filteredSessions.map(renderSessionCard)
            )}
          </div>
        </div>

        {/* Right Panel: Chat Conversation */}
        <div className={`${showInfoPanel && selectedSession ? 'lg:col-span-6' : 'lg:col-span-9'} card flex flex-col overflow-hidden p-0`}>
          {!selectedSession ? (
            <div className="flex-1 flex flex-col items-center justify-center text-secondary-400 dark:text-gray-500">
              <MessageSquare size={48} className="mb-4 opacity-30" />
              <p className="text-lg font-medium">No chat selected</p>
              <p className="text-sm mt-1">Select a chat from the sidebar to start messaging</p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="flex items-center justify-between px-5 py-3 border-b border-gray-200 dark:border-secondary-700 bg-white dark:bg-secondary-800">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-10 h-10 rounded-full bg-primary-200 dark:bg-primary-800 flex items-center justify-center font-semibold text-sm text-primary-700 dark:text-primary-200">
                      {getUserInitial(selectedSession)}
                    </div>
                    {selectedSession.status !== 'closed' && (
                      <div
                        className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-white dark:border-secondary-800 ${
                          selectedSession.status === 'active' ? 'bg-green-500' : 'bg-yellow-500'
                        }`}
                      />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-secondary-900 dark:text-white text-sm">
                      {getUserDisplayName(selectedSession)}
                    </h3>
                    <div className="flex items-center gap-2">
                      {renderStatusBadge(selectedSession.status)}
                      <span className="text-xs text-secondary-400 dark:text-gray-500">
                        {getSessionDuration(selectedSession)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {selectedSession.status === 'waiting' && (
                    <button
                      onClick={() => handleAcceptChat(selectedSession)}
                      className="px-3 py-1.5 text-xs font-medium rounded-md bg-green-600 hover:bg-green-700 text-white transition-colors flex items-center gap-1.5 mr-2"
                    >
                      <Check size={14} />
                      Accept
                    </button>
                  )}
                  {selectedSession.status === 'active' && (
                    <>
                      <button
                        onClick={handleReleaseChat}
                        disabled={releaseChatMutation.isPending}
                        className="px-3 py-1.5 text-xs font-medium rounded-md bg-yellow-500 hover:bg-yellow-600 text-white transition-colors flex items-center gap-1.5"
                        title="Release back to queue"
                      >
                        {releaseChatMutation.isPending ? (
                          <Loader2 size={12} className="animate-spin" />
                        ) : (
                          <Users size={12} />
                        )}
                        Release
                      </button>
                      <button
                        onClick={() => setShowRatingRequest(true)}
                        className="px-3 py-1.5 text-xs font-medium rounded-md bg-blue-500 hover:bg-blue-600 text-white transition-colors flex items-center gap-1.5"
                        title="End chat with rating request"
                      >
                        <Star size={12} />
                        End + Rate
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setShowInfoPanel(!showInfoPanel)}
                    className={`p-2 rounded-lg transition-all ${
                      showInfoPanel
                        ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400'
                        : 'hover:bg-gray-100 dark:hover:bg-secondary-700 text-secondary-500 dark:text-gray-400'
                    }`}
                    title="Customer info"
                  >
                    <Users size={16} />
                  </button>
                  {selectedSession.status !== 'closed' && (
                    <button
                      onClick={() => setShowCloseConfirm(true)}
                      className="p-2 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-all text-red-500"
                      title="Close chat"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>
              </div>

              {/* Close Confirmation Bar */}
              {showCloseConfirm && (
                <div className="flex items-center justify-between px-5 py-2.5 bg-red-50 dark:bg-red-900/20 border-b border-red-200 dark:border-red-800">
                  <div className="flex items-center gap-2 text-sm text-red-700 dark:text-red-400">
                    <AlertCircle size={16} />
                    <span>Close this chat session?</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowCloseConfirm(false)}
                      className="px-3 py-1 text-xs font-medium rounded-md bg-white dark:bg-secondary-700 border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-600 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCloseChat}
                      disabled={closeChatMutation.isPending}
                      className="px-3 py-1 text-xs font-medium rounded-md bg-red-600 hover:bg-red-700 text-white transition-colors flex items-center gap-1"
                    >
                      {closeChatMutation.isPending ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <X size={12} />
                      )}
                      Close Chat
                    </button>
                  </div>
                </div>
              )}

              {/* Rating Request Confirmation */}
              {showRatingRequest && (
                <div className="flex items-center justify-between px-5 py-2.5 bg-blue-50 dark:bg-blue-900/20 border-b border-blue-200 dark:border-blue-800">
                  <div className="flex items-center gap-2 text-sm text-blue-700 dark:text-blue-400">
                    <Star size={16} />
                    <span>Send rating request and close chat?</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowRatingRequest(false)}
                      className="px-3 py-1 text-xs font-medium rounded-md bg-white dark:bg-secondary-700 border border-gray-300 dark:border-secondary-600 text-secondary-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-secondary-600 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleEndWithRating}
                      disabled={closeChatMutation.isPending}
                      className="px-3 py-1 text-xs font-medium rounded-md bg-blue-600 hover:bg-blue-700 text-white transition-colors flex items-center gap-1"
                    >
                      {closeChatMutation.isPending ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <Star size={12} />
                      )}
                      Send Rating + Close
                    </button>
                  </div>
                </div>
              )}

              {/* Messages */}
              <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3 bg-gray-50 dark:bg-secondary-900/50">
                {messagesLoading ? (
                  <div className="flex items-center justify-center py-12">
                    <Loader2 size={24} className="animate-spin text-primary-700" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-12 text-secondary-400 dark:text-gray-500">
                    <MessageCircle size={32} className="mb-2 opacity-50" />
                    <p className="text-sm">No messages yet</p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isStaff = msg.sender_id !== selectedSession.user_id
                    const isSystem = msg.message_type === 'system'
                    if (isSystem) {
                      return (
                        <div key={msg.id} className="flex justify-center">
                          <div className="px-4 py-1.5 rounded-full bg-gray-200 dark:bg-secondary-700 text-xs text-secondary-500 dark:text-gray-400">
                            {msg.content}
                          </div>
                        </div>
                      )
                    }
                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isStaff ? 'justify-end' : 'justify-start'} group`}
                      >
                        {!isStaff && (
                          <div className="w-8 h-8 rounded-full bg-primary-200 dark:bg-primary-800 flex items-center justify-center font-semibold text-xs text-primary-700 dark:text-primary-200 mr-2 flex-shrink-0 mt-1">
                            {getUserInitial(selectedSession)}
                          </div>
                        )}
                        <div className="flex flex-col max-w-[70%]">
                          {!isStaff && msg.sender_name && (
                            <p className="text-[10px] font-medium text-primary-600 dark:text-primary-400 mb-0.5 ml-1">
                              {msg.sender_name}
                            </p>
                          )}
                          {isStaff && (
                            <p className="text-[10px] font-medium text-green-600 dark:text-green-400 mb-0.5 mr-1 text-right">
                              You (Agent)
                            </p>
                          )}
                          <div
                            className={`px-4 py-2.5 rounded-2xl ${
                              isStaff
                                ? 'bg-primary-600 text-white rounded-br-sm'
                                : 'bg-white dark:bg-secondary-700 text-secondary-900 dark:text-gray-100 shadow-sm border border-gray-100 dark:border-secondary-600 rounded-bl-sm'
                            }`}
                          >
                            <p className="text-sm leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                          </div>
                          <p
                            className={`text-[10px] mt-0.5 opacity-0 group-hover:opacity-100 transition-opacity ${
                              isStaff ? 'text-secondary-400 dark:text-gray-500 text-right mr-1' : 'text-secondary-400 dark:text-gray-500 ml-1'
                            }`}
                          >
                            {formatTime(msg.created_at)}
                          </p>
                        </div>
                        {isStaff && (
                          <div className="w-8 h-8 rounded-full bg-green-200 dark:bg-green-800 flex items-center justify-center font-semibold text-xs text-green-700 dark:text-green-200 ml-2 flex-shrink-0 mt-1">
                            A
                          </div>
                        )}
                      </div>
                    )
                  })
                )}

                {/* Typing indicator */}
                {typingIndicator && selectedSession.status === 'active' && (
                  <div className="flex items-end gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary-200 dark:bg-primary-800 flex items-center justify-center font-semibold text-xs text-primary-700 dark:text-primary-200 flex-shrink-0">
                      {getUserInitial(selectedSession)}
                    </div>
                    <div>
                      <p className="text-[10px] text-secondary-400 dark:text-gray-500 mb-1 ml-1">
                        {getUserDisplayName(selectedSession)} is typing...
                      </p>
                      <div className="bg-white dark:bg-secondary-700 shadow-sm rounded-2xl rounded-bl-md px-4 py-3">
                        <div className="flex gap-1.5">
                          <div className="w-2 h-2 bg-secondary-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                          <div className="w-2 h-2 bg-secondary-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                          <div className="w-2 h-2 bg-secondary-400 dark:bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Input Area */}
              {selectedSession.status !== 'closed' ? (
                <div className="px-5 py-3 border-t border-gray-200 dark:border-secondary-700 bg-white dark:bg-secondary-800">
                  {/* Quick responses dropdown */}
                  {showQuickResponses && (
                    <div className="mb-3 p-2 bg-gray-50 dark:bg-secondary-700 rounded-lg border border-gray-200 dark:border-secondary-600 max-h-48 overflow-y-auto">
                      <p className="text-xs font-medium text-secondary-500 dark:text-gray-400 mb-2 px-2">
                        Quick Responses
                      </p>
                      {QUICK_RESPONSES.map((response, idx) => (
                        <button
                          key={idx}
                          onClick={() => handleQuickResponse(response)}
                          className="w-full text-left px-3 py-2 text-sm text-secondary-700 dark:text-gray-300 hover:bg-primary-50 dark:hover:bg-primary-900/20 rounded-md transition-colors"
                        >
                          {response}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="flex items-end gap-3">
                    <button
                      onClick={() => setShowQuickResponses(!showQuickResponses)}
                      className={`p-2.5 rounded-lg transition-all flex-shrink-0 ${
                        showQuickResponses
                          ? 'bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400'
                          : 'hover:bg-gray-100 dark:hover:bg-secondary-700 text-secondary-500 dark:text-gray-400'
                      }`}
                      title="Quick responses"
                    >
                      <Zap size={18} />
                    </button>
                    <textarea
                      ref={inputRef}
                      placeholder="Type a message..."
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault()
                          handleSend()
                        }
                      }}
                      disabled={sendMessageMutation.isPending}
                      rows={1}
                      className="input-field flex-1 resize-none min-h-[42px] max-h-[120px] dark:bg-gray-700 dark:text-white dark:border-gray-600"
                      style={{ height: 'auto' }}
                    />
                    <button
                      onClick={handleSend}
                      disabled={sendMessageMutation.isPending || !newMessage.trim()}
                      className="btn-primary flex items-center justify-center gap-2 px-4 py-2.5 disabled:opacity-50 disabled:cursor-not-allowed flex-shrink-0"
                    >
                      {sendMessageMutation.isPending ? (
                        <Loader2 size={18} className="animate-spin" />
                      ) : (
                        <Send size={18} />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="px-5 py-3 border-t border-gray-200 dark:border-secondary-700 bg-gray-50 dark:bg-secondary-800/50 text-center">
                  <p className="text-sm text-secondary-400 dark:text-gray-500">
                    This chat session has been closed
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Customer Info Sidebar */}
        {showInfoPanel && selectedSession && (
          <div className="lg:col-span-3 card overflow-y-auto p-0">
            <div className="p-5 border-b border-gray-200 dark:border-secondary-700">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold text-secondary-900 dark:text-white text-sm">
                  Customer Info
                </h3>
                <button
                  onClick={() => setShowInfoPanel(false)}
                  className="p-1 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded transition-all"
                >
                  <X size={14} className="text-secondary-400" />
                </button>
              </div>

              {/* User avatar */}
              <div className="flex flex-col items-center text-center mb-4">
                <div className="w-16 h-16 rounded-full bg-primary-200 dark:bg-primary-800 flex items-center justify-center font-bold text-xl text-primary-700 dark:text-primary-200 mb-2">
                  {getUserInitial(selectedSession)}
                </div>
                <p className="font-semibold text-secondary-900 dark:text-white">
                  {getUserDisplayName(selectedSession)}
                </p>
                {selectedSession.user_email && (
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-0.5">
                    {selectedSession.user_email}
                  </p>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Name */}
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center flex-shrink-0">
                  <Users size={14} className="text-blue-600 dark:text-blue-400" />
                </div>
                <div>
                  <p className="text-xs text-secondary-400 dark:text-gray-500">Name</p>
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">
                    {getUserDisplayName(selectedSession)}
                  </p>
                </div>
              </div>

              {/* Email */}
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center flex-shrink-0">
                  <Mail size={14} className="text-green-600 dark:text-green-400" />
                </div>
                <div>
                  <p className="text-xs text-secondary-400 dark:text-gray-500">Email</p>
                  <p className="text-sm font-medium text-secondary-900 dark:text-white truncate">
                    {selectedSession.user_email || 'N/A'}
                  </p>
                </div>
              </div>

              {/* Tier */}
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center flex-shrink-0">
                  <Star size={14} className="text-yellow-600 dark:text-yellow-400" />
                </div>
                <div>
                  <p className="text-xs text-secondary-400 dark:text-gray-500">Tier</p>
                  <p className="text-sm font-medium text-secondary-900 dark:text-white capitalize">
                    {selectedSession.user_tier || 'Standard'}
                  </p>
                </div>
              </div>

              {/* Active Bookings */}
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-900/30 flex items-center justify-center flex-shrink-0">
                  <CreditCard size={14} className="text-purple-600 dark:text-purple-400" />
                </div>
                <div>
                  <p className="text-xs text-secondary-400 dark:text-gray-500">Active Bookings</p>
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">
                    {selectedSession.active_bookings ?? 0}
                  </p>
                </div>
              </div>

              {/* Open Tickets */}
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-red-100 dark:bg-red-900/30 flex items-center justify-center flex-shrink-0">
                  <Ticket size={14} className="text-red-600 dark:text-red-400" />
                </div>
                <div>
                  <p className="text-xs text-secondary-400 dark:text-gray-500">Open Tickets</p>
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">
                    {selectedSession.open_tickets ?? 0}
                  </p>
                </div>
              </div>

              <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
                <div>
                  <p className="text-xs font-medium text-secondary-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                    Session ID
                  </p>
                  <p className="text-sm text-secondary-700 dark:text-gray-300 font-mono truncate">
                    {selectedSession.id}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-medium text-secondary-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                  Duration
                </p>
                <p className="text-sm text-secondary-700 dark:text-gray-300 flex items-center gap-1.5">
                  <Clock size={14} className="text-secondary-400" />
                  {getSessionDuration(selectedSession)}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-secondary-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                  Started
                </p>
                <p className="text-sm text-secondary-700 dark:text-gray-300">
                  {formatDate(selectedSession.created_at)}
                </p>
              </div>

              {selectedSession.closed_at && (
                <div>
                  <p className="text-xs font-medium text-secondary-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                    Closed
                  </p>
                  <p className="text-sm text-secondary-700 dark:text-gray-300">
                    {formatDate(selectedSession.closed_at)}
                  </p>
                </div>
              )}

              <div>
                <p className="text-xs font-medium text-secondary-400 dark:text-gray-500 uppercase tracking-wider mb-1">
                  Messages
                </p>
                <p className="text-sm text-secondary-700 dark:text-gray-300 flex items-center gap-1.5">
                  <MessageCircle size={14} className="text-secondary-400" />
                  {messages.length} message{messages.length !== 1 ? 's' : ''}
                </p>
              </div>
            </div>

            {/* Session Actions */}
            {selectedSession.status !== 'closed' && (
              <div className="p-5 border-t border-gray-200 dark:border-secondary-700 space-y-2">
                {selectedSession.status === 'waiting' && (
                  <button
                    onClick={() => handleAcceptChat(selectedSession)}
                    className="w-full text-xs font-medium py-2 px-3 rounded-md bg-green-600 hover:bg-green-700 text-white transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Check size={14} />
                    Accept Chat
                  </button>
                )}
                {selectedSession.status === 'active' && (
                  <button
                    onClick={handleReleaseChat}
                    disabled={releaseChatMutation.isPending}
                    className="w-full text-xs font-medium py-2 px-3 rounded-md border border-yellow-300 dark:border-yellow-700 text-yellow-600 dark:text-yellow-400 hover:bg-yellow-50 dark:hover:bg-yellow-900/20 transition-colors flex items-center justify-center gap-1.5"
                  >
                    <Users size={14} />
                    Release to Queue
                  </button>
                )}
                <button
                  onClick={() => setShowCloseConfirm(true)}
                  className="w-full text-xs font-medium py-2 px-3 rounded-md border border-red-300 dark:border-red-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors flex items-center justify-center gap-1.5"
                >
                  <X size={14} />
                  Close Session
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-green-100 dark:bg-green-900/30 flex items-center justify-center">
            <MessageCircle size={20} className="text-green-600 dark:text-green-400" />
          </div>
          <div>
            <p className="text-secondary-500 dark:text-gray-400 text-xs">Active Chats</p>
            <p className="text-2xl font-bold text-secondary-900 dark:text-white">{activeSessions.length}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-yellow-100 dark:bg-yellow-900/30 flex items-center justify-center">
            <Clock size={20} className="text-yellow-600 dark:text-yellow-400" />
          </div>
          <div>
            <p className="text-secondary-500 dark:text-gray-400 text-xs">Waiting</p>
            <p className="text-2xl font-bold text-secondary-900 dark:text-white">{waitingSessions.length}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center">
            <Users size={20} className="text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <p className="text-secondary-500 dark:text-gray-400 text-xs">Total Sessions</p>
            <p className="text-2xl font-bold text-secondary-900 dark:text-white">{sessions.length}</p>
          </div>
        </div>
        <div className="card flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary-100 dark:bg-primary-900/30 flex items-center justify-center">
            <Check size={20} className="text-primary-600 dark:text-primary-400" />
          </div>
          <div>
            <p className="text-secondary-500 dark:text-gray-400 text-xs">Closed Today</p>
            <p className="text-2xl font-bold text-secondary-900 dark:text-white">{closedSessions.length}</p>
          </div>
        </div>
      </div>
    </div>
  )
}
