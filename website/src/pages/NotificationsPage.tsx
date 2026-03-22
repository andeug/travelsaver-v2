import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Bell, CheckCheck, Plane, CreditCard, PiggyBank, Settings,
  Loader2, Inbox, Calendar, AlertCircle, Gift, Shield, TrendingUp,
} from 'lucide-react'
import { notificationsApi } from '../services/api'
import { SEOHead } from '../components/shared/SEOHead'

type NotificationType = 'all' | 'bookings' | 'payments' | 'savings' | 'system'

const TYPE_CONFIG: Record<string, { icon: any; color: string; bg: string }> = {
  booking: { icon: Plane, color: 'text-blue-600', bg: 'bg-blue-100' },
  bookings: { icon: Plane, color: 'text-blue-600', bg: 'bg-blue-100' },
  payment: { icon: CreditCard, color: 'text-emerald-600', bg: 'bg-emerald-100' },
  payments: { icon: CreditCard, color: 'text-emerald-600', bg: 'bg-emerald-100' },
  savings: { icon: PiggyBank, color: 'text-purple-600', bg: 'bg-purple-100' },
  saving: { icon: PiggyBank, color: 'text-purple-600', bg: 'bg-purple-100' },
  reward: { icon: Gift, color: 'text-amber-600', bg: 'bg-amber-100' },
  rewards: { icon: Gift, color: 'text-amber-600', bg: 'bg-amber-100' },
  security: { icon: Shield, color: 'text-red-600', bg: 'bg-red-100' },
  system: { icon: Settings, color: 'text-gray-600 dark:text-gray-300', bg: 'bg-gray-100 dark:bg-gray-800' },
  alert: { icon: AlertCircle, color: 'text-orange-600', bg: 'bg-orange-100' },
  promotion: { icon: TrendingUp, color: 'text-teal-600', bg: 'bg-teal-100' },
}

function getTypeConfig(type: string) {
  return TYPE_CONFIG[type?.toLowerCase()] || TYPE_CONFIG.system
}

function formatTimeAgo(dateStr: string) {
  const now = new Date()
  const date = new Date(dateStr)
  const diff = now.getTime() - date.getTime()
  const mins = Math.floor(diff / 60000)
  const hours = Math.floor(diff / 3600000)
  const days = Math.floor(diff / 86400000)

  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
}

function groupByDate(notifications: any[]) {
  const groups: Record<string, any[]> = {}
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const yesterday = new Date(today)
  yesterday.setDate(yesterday.getDate() - 1)

  notifications.forEach((n) => {
    const date = new Date(n.created_at || n.date || Date.now())
    date.setHours(0, 0, 0, 0)

    let label: string
    if (date.getTime() === today.getTime()) {
      label = 'Today'
    } else if (date.getTime() === yesterday.getTime()) {
      label = 'Yesterday'
    } else {
      label = date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    }

    if (!groups[label]) groups[label] = []
    groups[label].push(n)
  })

  return groups
}

export function NotificationsPage() {
  const queryClient = useQueryClient()
  const [filter, setFilter] = useState<NotificationType>('all')

  const { data: notifData, isLoading, isError, error } = useQuery({
    queryKey: ['notifications', filter],
    queryFn: () => notificationsApi.list(filter !== 'all' ? { type: filter } : undefined),
  })

  const { data: statsData } = useQuery({
    queryKey: ['notifications-stats'],
    queryFn: () => notificationsApi.unreadCount(),
  })

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['notifications-stats'] })
    },
  })

  const markAllReadMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
      queryClient.invalidateQueries({ queryKey: ['notifications-stats'] })
    },
    onError: () => {
      // Silently handled — the button re-enables on failure
    },
  })

  const notifRaw = notifData?.data
  const notifications = Array.isArray(notifRaw)
    ? notifRaw
    : Array.isArray(notifRaw?.items)
    ? notifRaw.items
    : []
  const unreadCount = statsData?.data?.unread_count ?? notifications.filter((n: any) => !n.is_read).length

  const grouped = groupByDate(notifications)
  const filters: { key: NotificationType; label: string; icon: any }[] = [
    { key: 'all', label: 'All', icon: Bell },
    { key: 'bookings', label: 'Bookings', icon: Plane },
    { key: 'payments', label: 'Payments', icon: CreditCard },
    { key: 'savings', label: 'Savings', icon: PiggyBank },
    { key: 'system', label: 'System', icon: Settings },
  ]

  if (isLoading) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12 flex items-center justify-center">
      <SEOHead title="Notifications | TravelSaver" description="View your TravelSaver notifications and alerts." />
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col items-center gap-4">
          <Loader2 className="w-12 h-12 text-teal-600 animate-spin" />
          <p className="text-gray-600 dark:text-gray-300 text-lg">Loading notifications...</p>
        </motion.div>
      </div>
    )
  }

  if (isError) {
    return (
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12 flex items-center justify-center">
        <SEOHead title="Notifications | TravelSaver" description="View your TravelSaver notifications and alerts." />
        <div className="text-center">
          <AlertCircle className="w-12 h-12 text-red-400 mx-auto mb-4" />
          <h2 className="text-xl font-bold mb-2">Failed to load notifications</h2>
          <p className="text-gray-500 dark:text-gray-400 mb-4">
            {(error as any)?.message || 'Something went wrong. Please try again.'}
          </p>
          <button
            onClick={() => queryClient.invalidateQueries({ queryKey: ['notifications'] })}
            className="btn-primary"
          >
            Retry
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900 py-12">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="flex items-center justify-between mb-8"
        >
          <div>
            <h1 className="text-3xl font-bold mb-1">Notifications</h1>
            <p className="text-gray-600 dark:text-gray-300">
              {unreadCount > 0
                ? `You have ${unreadCount} unread notification${unreadCount > 1 ? 's' : ''}`
                : 'All caught up!'}
            </p>
          </div>
          {unreadCount > 0 && (
            <button
              onClick={() => markAllReadMutation.mutate()}
              disabled={markAllReadMutation.isPending}
              className="flex items-center gap-2 px-4 py-2 text-teal-600 bg-teal-50 rounded-lg font-semibold hover:bg-teal-100 transition-colors text-sm"
            >
              {markAllReadMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCheck className="w-4 h-4" />
              )}
              Mark all read
            </button>
          )}
        </motion.div>

        {/* Filters */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="flex gap-2 mb-8 overflow-x-auto pb-2"
        >
          {filters.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setFilter(key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold whitespace-nowrap transition-all ${
                filter === key
                  ? 'bg-teal-600 text-white shadow-md'
                  : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </motion.div>

        {/* Notifications List */}
        {notifications.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="card p-12 text-center"
          >
            <div className="w-20 h-20 bg-gray-100 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-4">
              <Inbox className="w-10 h-10 text-gray-300" />
            </div>
            <h3 className="text-xl font-bold mb-2">No notifications</h3>
            <p className="text-gray-500 dark:text-gray-400">
              {filter === 'all'
                ? "You're all caught up! Check back later."
                : `No ${filter} notifications to display.`}
            </p>
          </motion.div>
        ) : (
          <div className="space-y-8">
            <AnimatePresence>
              {Object.entries(grouped).map(([dateLabel, items]) => (
                <motion.div
                  key={dateLabel}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{dateLabel}</h3>
                    <div className="flex-1 border-t border-gray-200 dark:border-gray-700" />
                  </div>

                  <div className="space-y-2">
                    {items.map((notification: any, idx: number) => {
                      const config = getTypeConfig(notification.type || notification.category || 'system')
                      const Icon = config.icon
                      const isRead = notification.is_read || notification.read

                      return (
                        <motion.div
                          key={notification.id || idx}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.05 }}
                          onClick={() => {
                            if (!isRead && notification.id) {
                              markReadMutation.mutate(notification.id)
                            }
                          }}
                          className={`card p-4 flex items-start gap-4 cursor-pointer transition-all hover:shadow-md ${
                            !isRead ? 'border-l-4 border-l-teal-600 bg-teal-50/30' : ''
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 ${config.bg}`}>
                            <Icon className={`w-5 h-5 ${config.color}`} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <p className={`font-semibold text-sm ${!isRead ? 'text-gray-900 dark:text-white' : 'text-gray-600 dark:text-gray-300'}`}>
                                {notification.title || notification.subject || 'Notification'}
                              </p>
                              <span className="text-xs text-gray-400 whitespace-nowrap flex-shrink-0">
                                {formatTimeAgo(notification.created_at || notification.date || new Date().toISOString())}
                              </span>
                            </div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2">
                              {notification.message || notification.body || notification.content || ''}
                            </p>
                          </div>
                          {!isRead && (
                            <div className="w-2.5 h-2.5 bg-teal-600 rounded-full flex-shrink-0 mt-1.5" />
                          )}
                        </motion.div>
                      )
                    })}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  )
}
