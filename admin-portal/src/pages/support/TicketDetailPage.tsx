import React, { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, Send, Paperclip } from 'lucide-react'

const mockTicketDetail = {
  id: 'TK001',
  subject: 'Payment failed on booking',
  user: {
    name: 'Alice Brown',
    email: 'alice.brown@example.com',
    phone: '+1 (555) 987-6543',
  },
  priority: 'high',
  status: 'open',
  category: 'Billing',
  created: '2024-03-10 14:32:00',
  lastUpdated: '2024-03-10 16:45:00',
  description:
    'I attempted to book a hotel in Paris but my payment keeps getting declined. I have tried multiple cards but the system returns an error. Please help.',
  messages: [
    {
      id: 1,
      author: 'Alice Brown',
      role: 'Customer',
      message: 'I attempted to book a hotel in Paris but my payment keeps getting declined.',
      time: '2024-03-10 14:32:00',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=alice',
    },
    {
      id: 2,
      author: 'Support Team - John',
      role: 'Support',
      message:
        'Thank you for contacting us! I understand your frustration. Let me check your account and see what might be causing the issue.',
      time: '2024-03-10 15:10:00',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
    },
    {
      id: 3,
      author: 'Alice Brown',
      role: 'Customer',
      message:
        'I have tried 3 different credit cards. This is very frustrating. I need this to be resolved urgently.',
      time: '2024-03-10 15:45:00',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=alice',
    },
    {
      id: 4,
      author: 'Support Team - John',
      role: 'Support',
      message:
        'I found the issue! There was a temporary payment gateway issue on our end. This has now been fixed. Please try again.',
      time: '2024-03-10 16:20:00',
      avatar: 'https://api.dicebear.com/7.x/avataaars/svg?seed=john',
    },
  ],
}

export default function TicketDetailPage() {
  const { id } = useParams()
  const [newMessage, setNewMessage] = useState('')
  const [selectedAction, setSelectedAction] = useState<string | null>(null)
  const ticket = mockTicketDetail

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'high':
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
        return 'bg-red-100 dark:bg-red-900'
      case 'in-progress':
        return 'bg-yellow-100 dark:bg-yellow-900'
      default:
        return 'bg-green-100 dark:bg-green-900'
    }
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
            {ticket.priority.charAt(0).toUpperCase() + ticket.priority.slice(1)} Priority
          </span>
          <span
            className={`px-4 py-2 rounded-lg font-semibold text-sm ${getStatusColor(
              ticket.status
            )}`}
          >
            {ticket.status.charAt(0).toUpperCase() + ticket.status.slice(1)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Customer Info */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Customer Information
            </h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Name
                </p>
                <p className="font-semibold text-secondary-900 dark:text-white mt-1">
                  {ticket.user.name}
                </p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Email
                </p>
                <p className="text-secondary-700 dark:text-gray-300 mt-1">{ticket.user.email}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Phone
                </p>
                <p className="text-secondary-700 dark:text-gray-300 mt-1">{ticket.user.phone}</p>
              </div>
            </div>
          </div>

          {/* Conversation */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
              Conversation
            </h3>
            <div className="space-y-4 mb-6 max-h-96 overflow-y-auto">
              {ticket.messages.map((msg) => (
                <div key={msg.id} className={`flex gap-3 ${msg.role === 'Support' ? 'flex-row-reverse' : ''}`}>
                  <img
                    src={msg.avatar}
                    alt={msg.author}
                    className="w-10 h-10 rounded-full flex-shrink-0"
                  />
                  <div className={msg.role === 'Support' ? 'text-right' : ''}>
                    <div className="flex items-center gap-2 mb-1">
                      <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                        {msg.author}
                      </p>
                      <span className="text-xs text-secondary-500 dark:text-gray-400">
                        {msg.role}
                      </span>
                    </div>
                    <div
                      className={`inline-block p-4 rounded-lg max-w-xs ${
                        msg.role === 'Support'
                          ? 'bg-primary-100 dark:bg-primary-900 text-primary-900 dark:text-primary-100'
                          : 'bg-gray-100 dark:bg-secondary-700 text-secondary-900 dark:text-gray-100'
                      }`}
                    >
                      <p className="text-sm">{msg.message}</p>
                    </div>
                    <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                      {msg.time}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Reply Box */}
            <div className="border-t border-gray-200 dark:border-secondary-700 pt-4">
              <div className="space-y-3">
                <textarea
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  placeholder="Type your message here..."
                  rows={3}
                  className="input-field"
                />
                <div className="flex items-center justify-between">
                  <button className="flex items-center gap-2 text-secondary-700 dark:text-gray-300 hover:text-secondary-900 dark:hover:text-white transition-colors">
                    <Paperclip size={18} />
                    <span className="text-sm font-medium">Attach Files</span>
                  </button>
                  <button className="btn-primary flex items-center gap-2">
                    <Send size={18} />
                    Send Reply
                  </button>
                </div>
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
                <p className="text-secondary-900 dark:text-white mt-1">{ticket.category}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Created
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{ticket.created}</p>
              </div>
              <div>
                <p className="text-xs text-secondary-600 dark:text-gray-400 uppercase font-semibold">
                  Last Updated
                </p>
                <p className="text-secondary-900 dark:text-white mt-1">{ticket.lastUpdated}</p>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="card">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
              Actions
            </h3>
            <div className="space-y-2">
              <button className="btn-primary w-full text-sm">Resolve Ticket</button>
              <button className="btn-secondary w-full text-sm">Change Priority</button>
              <button className="btn-ghost w-full border border-gray-300 dark:border-secondary-600 text-sm">
                Assign to Team
              </button>
              <button className="btn-ghost w-full border border-red-300 dark:border-red-600 text-red-600 dark:text-red-400 text-sm">
                Close Ticket
              </button>
            </div>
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
