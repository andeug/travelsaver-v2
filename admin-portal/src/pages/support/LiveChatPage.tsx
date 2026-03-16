import React, { useState } from 'react'
import { Send, Phone, Video, MoreVertical } from 'lucide-react'

const mockChats = [
  {
    id: 1,
    user: 'John Smith',
    status: 'active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
    message: 'Hi, I have a question about my booking',
    time: 'now',
  },
  {
    id: 2,
    user: 'Sarah Johnson',
    status: 'waiting',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=sarah',
    message: 'Waiting to connect with agent',
    time: '2 min',
  },
  {
    id: 3,
    user: 'Michael Chen',
    status: 'active',
    avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=michael',
    message: 'Thank you for your help!',
    time: '5 min',
  },
]

const currentChat = {
  id: 1,
  user: 'John Smith',
  status: 'active',
  avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
  messages: [
    {
      id: 1,
      author: 'John Smith',
      message: 'Hi, I have a question about my booking',
      time: '14:32',
      isAgent: false,
    },
    {
      id: 2,
      author: 'Support Agent',
      message: 'Hello! I would be happy to help you. What is your question?',
      time: '14:33',
      isAgent: true,
    },
    {
      id: 3,
      author: 'John Smith',
      message: 'I need to change my check-in date. Is that possible?',
      time: '14:34',
      isAgent: false,
    },
    {
      id: 4,
      author: 'Support Agent',
      message: 'Of course! Check-in date changes are typically allowed up to 48 hours before your booking. What new date would you like?',
      time: '14:35',
      isAgent: true,
    },
  ],
}

export default function LiveChatPage() {
  const [newMessage, setNewMessage] = useState('')
  const [selectedChat, setSelectedChat] = useState(currentChat.id)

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
              Active Chats
            </h3>
            <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
              {mockChats.filter((c) => c.status === 'active').length} active conversations
            </p>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 mt-4">
            {mockChats.map((chat) => (
              <button
                key={chat.id}
                onClick={() => setSelectedChat(chat.id)}
                className={`w-full text-left p-3 rounded-lg transition-all ${
                  selectedChat === chat.id
                    ? 'bg-primary-700 text-white'
                    : 'hover:bg-gray-100 dark:hover:bg-secondary-700'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className="relative">
                    <img
                      src={chat.avatar}
                      alt={chat.user}
                      className="w-10 h-10 rounded-full"
                    />
                    <div
                      className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white dark:border-secondary-800 ${
                        chat.status === 'active' ? 'bg-green-500' : 'bg-yellow-500'
                      }`}
                    ></div>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p
                      className={`font-semibold text-sm ${
                        selectedChat === chat.id
                          ? 'text-white'
                          : 'text-secondary-900 dark:text-white'
                      }`}
                    >
                      {chat.user}
                    </p>
                    <p
                      className={`text-xs truncate ${
                        selectedChat === chat.id
                          ? 'text-white/80'
                          : 'text-secondary-500 dark:text-gray-400'
                      }`}
                    >
                      {chat.message}
                    </p>
                  </div>
                  <span
                    className={`text-xs whitespace-nowrap ${
                      selectedChat === chat.id
                        ? 'text-white/70'
                        : 'text-secondary-500 dark:text-gray-400'
                    }`}
                  >
                    {chat.time}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Chat Window */}
        <div className="lg:col-span-3 card flex flex-col overflow-hidden">
          {/* Header */}
          <div className="flex items-center justify-between pb-4 border-b border-gray-200 dark:border-secondary-700">
            <div className="flex items-center gap-3">
              <img
                src={currentChat.avatar}
                alt={currentChat.user}
                className="w-10 h-10 rounded-full"
              />
              <div>
                <h3 className="font-semibold text-secondary-900 dark:text-white">
                  {currentChat.user}
                </h3>
                <p className="text-xs text-secondary-500 dark:text-gray-400">
                  {currentChat.status === 'active' ? '🟢 Active' : '🟡 Waiting'}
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
            {currentChat.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex gap-3 ${msg.isAgent ? 'flex-row-reverse' : ''}`}
              >
                <div
                  className={`inline-block max-w-xs p-3 rounded-lg ${
                    msg.isAgent
                      ? 'bg-primary-100 dark:bg-primary-900 text-primary-900 dark:text-primary-100'
                      : 'bg-gray-100 dark:bg-secondary-700 text-secondary-900 dark:text-gray-100'
                  }`}
                >
                  <p className="text-sm">{msg.message}</p>
                  <p className="text-xs opacity-70 mt-1">{msg.time}</p>
                </div>
              </div>
            ))}
          </div>

          {/* Input */}
          <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
            <div className="flex gap-3">
              <input
                type="text"
                placeholder="Type a message..."
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                className="input-field flex-1"
              />
              <button className="btn-primary flex items-center gap-2">
                <Send size={18} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Active Chats</p>
          <p className="text-3xl font-bold text-green-600">12</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Waiting</p>
          <p className="text-3xl font-bold text-yellow-600">3</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Avg Response Time</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">2.5m</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Satisfaction</p>
          <p className="text-3xl font-bold text-primary-700">4.8/5</p>
        </div>
      </div>
    </div>
  )
}
