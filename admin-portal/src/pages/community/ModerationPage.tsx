import React, { useState } from 'react'
import { AlertCircle, Trash2, Ban, MessageCircle, CheckCircle } from 'lucide-react'

const mockModeratorReports = [
  {
    id: 1,
    user: 'spam_bot_123',
    content: 'CLICK HERE FOR FREE MONEY!!!',
    type: 'spam',
    reportedBy: 'john.smith@example.com',
    date: '2024-03-10',
    status: 'pending',
  },
  {
    id: 2,
    user: 'user_aggressive',
    content: 'Offensive comment towards other users',
    type: 'hate_speech',
    reportedBy: 'sarah.j@example.com',
    date: '2024-03-10',
    status: 'pending',
  },
  {
    id: 3,
    user: 'fake_reviews',
    content: 'Posted same 5-star review for 20 destinations',
    type: 'fraud',
    reportedBy: 'moderation@travelsaver.com',
    date: '2024-03-09',
    status: 'resolved',
  },
  {
    id: 4,
    user: 'profile_spam',
    content: 'Inappropriate profile images',
    type: 'inappropriate',
    reportedBy: 'emily.davis@example.com',
    date: '2024-03-09',
    status: 'resolved',
  },
  {
    id: 5,
    user: 'adult_content',
    content: 'Posted explicit content in public forum',
    type: 'inappropriate',
    reportedBy: 'bob.martinez@example.com',
    date: '2024-03-08',
    status: 'pending',
  },
]

export default function ModerationPage() {
  const [filterStatus, setFilterStatus] = useState('pending')
  const [selectedReport, setSelectedReport] = useState<number | null>(null)

  const filteredReports = mockModeratorReports.filter(
    (report) => filterStatus === 'all' || report.status === filterStatus
  )

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'spam':
        return 'badge-warning'
      case 'hate_speech':
        return 'badge-danger'
      case 'fraud':
        return 'badge-danger'
      case 'inappropriate':
        return 'badge-danger'
      default:
        return 'badge-info'
    }
  }

  const getTypeLabel = (type: string) => {
    return type.replace(/_/g, ' ').toUpperCase()
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">
          Community Moderation
        </h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Review and manage community reports and violations
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Pending Reports</p>
          <p className="text-3xl font-bold text-red-600">
            {mockModeratorReports.filter((r) => r.status === 'pending').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Resolved</p>
          <p className="text-3xl font-bold text-green-600">
            {mockModeratorReports.filter((r) => r.status === 'resolved').length}
          </p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Users Banned</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">8</p>
        </div>
        <div className="card">
          <p className="text-secondary-500 text-sm mb-2">Avg Response Time</p>
          <p className="text-3xl font-bold text-secondary-900 dark:text-white">2.4 hrs</p>
        </div>
      </div>

      {/* Filters */}
      <div className="card">
        <div className="flex gap-2">
          {['pending', 'resolved', 'all'].map((status) => (
            <button
              key={status}
              onClick={() => setFilterStatus(status)}
              className={`px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                filterStatus === status
                  ? 'bg-primary-700 text-white'
                  : 'bg-gray-100 dark:bg-secondary-700 text-secondary-700 dark:text-gray-300'
              }`}
            >
              {status === 'pending'
                ? 'Pending'
                : status === 'resolved'
                  ? 'Resolved'
                  : 'All Reports'}
            </button>
          ))}
        </div>
      </div>

      {/* Reports */}
      <div className="space-y-4">
        {filteredReports.map((report) => (
          <div
            key={report.id}
            className={`card border-l-4 cursor-pointer transition-all hover:shadow-lg ${
              report.status === 'pending'
                ? 'border-red-500 bg-red-50 dark:bg-red-900/20'
                : 'border-green-500'
            }`}
            onClick={() => setSelectedReport(selectedReport === report.id ? null : report.id)}
          >
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-start gap-3 flex-1">
                <AlertCircle
                  size={24}
                  className={
                    report.status === 'pending' ? 'text-red-600' : 'text-green-600'
                  }
                />
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <h3 className="font-semibold text-secondary-900 dark:text-white">
                      {report.user}
                    </h3>
                    <span className={`badge text-xs ${getTypeColor(report.type)}`}>
                      {getTypeLabel(report.type)}
                    </span>
                  </div>
                  <p className="text-secondary-700 dark:text-gray-300 text-sm mb-2">
                    {report.content}
                  </p>
                  <div className="flex items-center gap-4 text-xs text-secondary-500 dark:text-gray-400">
                    <span>Reported by: {report.reportedBy}</span>
                    <span>Date: {report.date}</span>
                  </div>
                </div>
              </div>
              <span
                className={`badge text-xs ${
                  report.status === 'pending' ? 'badge-warning' : 'badge-success'
                }`}
              >
                {report.status === 'pending' ? 'Pending' : 'Resolved'}
              </span>
            </div>

            {/* Expanded Details */}
            {selectedReport === report.id && (
              <div className="pt-4 border-t border-gray-200 dark:border-secondary-700 space-y-4">
                <div>
                  <p className="text-sm font-semibold text-secondary-900 dark:text-white mb-2">
                    User Details
                  </p>
                  <div className="p-3 bg-white dark:bg-secondary-700 rounded-lg text-sm">
                    <p>
                      <span className="text-secondary-600 dark:text-gray-400">Username:</span>{' '}
                      {report.user}
                    </p>
                    <p>
                      <span className="text-secondary-600 dark:text-gray-400">Account Status:</span>{' '}
                      Active
                    </p>
                    <p>
                      <span className="text-secondary-600 dark:text-gray-400">Member Since:</span> 2 months
                      ago
                    </p>
                  </div>
                </div>

                {report.status === 'pending' && (
                  <div className="flex gap-2">
                    <button className="flex-1 btn-primary flex items-center justify-center gap-2 text-sm">
                      <CheckCircle size={16} />
                      Mark as Resolved
                    </button>
                    <button className="flex-1 btn-secondary flex items-center justify-center gap-2 text-sm">
                      <MessageCircle size={16} />
                      Contact User
                    </button>
                  </div>
                )}

                <div className="flex gap-2">
                  <button className="flex-1 btn-ghost border border-yellow-300 dark:border-yellow-600 text-yellow-600 flex items-center justify-center gap-2 text-sm">
                    <AlertCircle size={16} />
                    Send Warning
                  </button>
                  <button className="flex-1 btn-ghost border border-red-300 dark:border-red-600 text-red-600 flex items-center justify-center gap-2 text-sm">
                    <Ban size={16} />
                    Ban User
                  </button>
                  <button className="flex-1 btn-ghost border border-red-300 dark:border-red-600 text-red-600 flex items-center justify-center gap-2 text-sm">
                    <Trash2 size={16} />
                    Delete Content
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Empty State */}
      {filteredReports.length === 0 && (
        <div className="card text-center py-12">
          <CheckCircle size={48} className="mx-auto text-green-600 mb-4" />
          <p className="text-secondary-600 dark:text-gray-400 text-lg mb-2">
            No pending reports
          </p>
          <p className="text-secondary-500 dark:text-gray-500 text-sm">
            Great job keeping the community safe!
          </p>
        </div>
      )}

      {/* Moderation Log */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
          Moderation History
        </h3>
        <div className="space-y-2">
          {[
            { action: 'Banned user spam_bot_456', date: '2 hours ago' },
            { action: 'Deleted inappropriate content', date: '4 hours ago' },
            { action: 'Warned user about policy violation', date: '1 day ago' },
          ].map((log, i) => (
            <div
              key={i}
              className="flex items-center justify-between p-3 border border-gray-200 dark:border-secondary-700 rounded-lg"
            >
              <p className="text-secondary-700 dark:text-gray-300 text-sm">{log.action}</p>
              <p className="text-xs text-secondary-500 dark:text-gray-500">{log.date}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
