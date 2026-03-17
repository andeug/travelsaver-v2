import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Send, Phone, Video, MoreVertical, Loader2 } from 'lucide-react'
import { supportApi } from '../../services/api'

export default function LiveChatPage() {
  const queryClient = useQueryClient()
  const [newMessage, setNewMessage] = useState('')
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null)

  const { data: sessionsData, isLoading: sessionsLoading } = useQuery({
    queryKey: ['chat-sessions'],
    queryFn: () => supportApi.chatSessions({ limit: 50 }),
    refetchInterval: 10000,
  })

  const sessions: any[] = (() => {
    const raw = sessionsData?.data
    if (Array.isArray(raw)) return raw
    if (raw?.items) return raw.items
    return []
  })()

  const activeSessions = sessions.filter((s: any) => s.status === 'active')
  const waitingSessions = sessions.filter((s: any) => s.status === 'waiting')

  const { data: messagesData, isLoading: messagesLoading } = useQuery({
    queryKey: ['chat-messages', selectedSessionId],
    queryFn: () => selectedSessionId ? supportApi.getChatMessages(selectedSessionId) : Promise.resolve({ data: [] }),
    enabled: !!selectedSessionId,
    refetchInterval: 5000,
  })

  const messages: any[] = (() => {
    const raw = messagesData?.data
    if (Array.isArray(raw)) return raw
    if (raw?.items) return raw.items
    return []
  })()

  const selectedSession = sessions.find((s: any) => s.id === selectedSessionId)

  const sendMessage = useMutation({
    mutationFn: (content: string) =>
      supportApi.sendChatMessage(selectedSessionId!, { content, message_type: 'text' }),
    onSuccess: () => {
      setNewMessage('')
      queryClient.invalidateQueries({ queryKey: ['chat-messages', selectedSessionId] })
    },
  })

  const handleSend = () => {
    if (!newMessage.trim() || !selectedSessionId) return
    sendMessage.mutate(newMessage)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Live Chat</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Monitor and manage live customer support chats
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 h-[600px]">
        {/* Chat List */}
        <div className="lg:col-span-1 card overflow-hidden flex flex-col">
          <div className="pb-4 border-b border-gray-200 dark:border-secondary-700">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Chat Sessions
            </h3>
            <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
              {activeSessions.length} active, {waitingSessions.length} waiting
            </p>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 mt-4">
            {sessionsLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 size={24} className="animate-spin text-primary-700" />
              </div>
            ) : sessions.length === 0 ? (
              <p className="text-secondary-500 text-sm text-center py-4">No chat sessions.</p>
            ) : (
              sessions.map((chat: any) => (
                <button
                  key={chat.id}
                  onClick={() => setSelectedSessionId(chat.id)}
                  className={`w-full text-left p-3 rounded-lg transition-all ${
                    selectedSessionId === chat.id
                      ? 'bg-primary-700 text-white'
                      : 'hover:bg-gray-100 dark:hover:bg-secondary-700'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="relative">
                      <div className="w-10 h-10 rounded-full bg-primary-200 dark:bg-primary-800 flex items-center justify-center font-semibold text-sm text-primary-700 dark:text-primary-200">
                        {(chat.user_name || 'U')[0]}
                      </div>
                      <div
                        className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white dark:border-secondary-800 ${
                          chat.status === 'active' ? 'bg-green-500' : 'bg-yellow-500'
                        }`}
                      ></div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <p
                        className={`font-semibold text-sm ${
                          selectedSessionId === chat.id
                            ? 'text-white'
                            : 'text-secondary-900 dark:text-white'
                        }`}
                      >
                        {chat.user_name || chat.user_email || 'Unknown User'}
                      </p>
                      <p
                        className={`text-xs ${
                          selectedSessionId === chat.id
                            ? 'text-white/80'
                            : 'text-secondary-500 dark:text-gray-400'
                        }`}
                      >
                        {chat.status}
                      </p>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Chat Window */}
        <div className="lg:col-span-3 card flex flex-col overflow-hidden">
          {!selectedSession ? (
            <div className="flex-1 flex items-center justify-center text-secondary-500">
              Select a chat session to view messages
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-secondary-700">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-200 dark:bg-primary-800 flex items-center justify-center font-semibold text-sm text-primary-700 dark:text-primary-200">
                    {(selectedSession.user_name || 'U')[0]}
                  </div>
                  <div>
                    <h3 className="font-semibold text-secondary-900 dark:text-white">
                      {selectedSession.user_name || 'Unknown User'}
                    </h3>
                    <p className="text-xs text-secondary-500 dark:text-gray-400">
                      {selectedSession.status === 'active' ? '🟢 Active' : '🟡 Waiting'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
                    <Phone size={18} className="text-secondary-700 dark:text-gray-300" />
                  </button>
                  <button className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
                    <Video size={18} className="text-secondary-700 dark:text-gray-300" />
                  </button>
                  <button className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
                    <MoreVertical size={18} className="text-secondary-700 dark:text-gray-300" />
                  </button>
                </div>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messagesLoading ? (
                  <div className="flex items-center justify-center py-8">
                    <Loader2 size={24} className="animate-spin text-primary-700" />
                  </div>
                ) : messages.length === 0 ? (
                  <p className="text-secondary-500 text-sm text-center py-4">No messages yet.</p>
                ) : (
                  messages.map((msg: any) => (
                    <div
                      key={msg.id}
                      className={`flex gap-3 ${msg.sender_id !== selectedSession.user_id ? 'flex-row-reverse' : ''}`}
                    >
                      <div
                        className={`inline-block max-w-xs p-3 rounded-lg ${
                          msg.sender_id !== selectedSession.user_id
                            ? 'bg-primary-100 dark:bg-primary-900 text-primary-900 dark:text-primary-100'
                            : 'bg-gray-100 dark:bg-secondary-700 text-secondary-900 dark:text-gray-100'
                        }`}
                      >
                        <p className="text-sm">{msg.content}</p>
                        <p className="text-xs opacity-70 mt-1">
                          {msg.created_at ? new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Input */}
              <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
                <div className="flex gap-3">
                  <input
                    type="text"
                    placeholder="Type a message..."
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                    className="input-field flex-1"
                  />
                  <button onClick={handleSend} disabled={sendMessage.isPending} className="btn-primary flex items-center gap-2">
                    {sendMessage.isPending ? <Loader2 size={18} className="animate-spin" /> : <Send size={18} />}
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Active Chats</p>
          <p className="text-3xl font-bold text-green-600">{activeSessions.length}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Waiting</p>
          <p className="text-3xl font-bold text-yellow-600">{waitingSessions.length}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Total Sessions</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">{sessions.length}</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Closed Today</p>
          <p className="text-3xl font-bold text-primary-700">
            {sessions.filter((s: any) => s.status === 'closed').length}
          </p>
        </div>
      </div>
    </div>
  )
}
