import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Search, Bell, Menu, LogOut, Settings, Moon, Sun, Check, CheckCheck, ExternalLink, Zap } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useSuperUser } from '../../contexts/SuperUserContext'
import { notificationsApi } from '../../services/api'
import type { Theme } from '../../contexts/ThemeContext'

interface Notification {
  id: string
  title: string
  message: string
  type: 'booking' | 'support' | 'system' | 'user' | 'payment' | 'alert'
  is_read: boolean
  created_at: string
  link?: string
}

// Map notification types to internal routes
function getNotificationLink(n: Notification): string | null {
  if (n.link) return n.link
  switch (n.type) {
    case 'booking': return '/bookings'
    case 'support': return '/support/tickets'
    case 'user': return '/users'
    case 'payment': return '/wallet'
    case 'alert': return '/dashboard'
    default: return null
  }
}

function timeAgo(dateStr: string): string {
  const now = Date.now()
  const then = new Date(dateStr).getTime()
  const diff = Math.max(0, now - then)
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(dateStr).toLocaleDateString()
}

interface TopBarProps {
  onMenuClick: () => void
  searchFocusTrigger?: number
}

export default function TopBar({ onMenuClick, searchFocusTrigger }: TopBarProps) {
  const { user, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const { superUserMode, toggleSuperUserMode, canEnableSuperUser } = useSuperUser()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [showThemeMenu, setShowThemeMenu] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const themeMenuRef = useRef<HTMLDivElement>(null)
  const notifMenuRef = useRef<HTMLDivElement>(null)

  // Fetch notifications
  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsApi.list({ limit: 20 }),
    refetchInterval: 30000, // Poll every 30s
    staleTime: 15000,
  })

  const _notifRaw = notifData?.data
  const notifications: Notification[] = Array.isArray(_notifRaw)
    ? _notifRaw
    : (_notifRaw?.items ?? _notifRaw?.results ?? [])
  const unreadCount = notifications.filter((n) => !n.is_read).length

  // Mark single as read
  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsApi.markRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  // Mark all as read
  const markAllReadMutation = useMutation({
    mutationFn: () => notificationsApi.markAllRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] })
    },
  })

  const handleNotificationClick = (n: Notification) => {
    if (!n.is_read) {
      markReadMutation.mutate(n.id)
    }
    const link = getNotificationLink(n)
    if (link) {
      navigate(link)
      setShowNotifications(false)
    }
  }

  // Focus search input when triggered by keyboard shortcut
  useEffect(() => {
    if (searchFocusTrigger && searchFocusTrigger > 0) {
      searchInputRef.current?.focus()
    }
  }, [searchFocusTrigger])

  // Close dropdowns when clicking outside
  const handleClickOutside = useCallback((e: MouseEvent) => {
    if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
      setShowUserMenu(false)
    }
    if (themeMenuRef.current && !themeMenuRef.current.contains(e.target as Node)) {
      setShowThemeMenu(false)
    }
    if (notifMenuRef.current && !notifMenuRef.current.contains(e.target as Node)) {
      setShowNotifications(false)
    }
  }, [])

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [handleClickOutside])

  // Listen for close-all-modals event (from Escape key)
  useEffect(() => {
    const handleCloseModals = () => {
      setShowUserMenu(false)
      setShowThemeMenu(false)
      setShowNotifications(false)
    }
    document.addEventListener('close-all-modals', handleCloseModals)
    return () => document.removeEventListener('close-all-modals', handleCloseModals)
  }, [])

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  const themes: Theme[] = ['light', 'dark', 'ocean', 'sunset', 'forest']

  return (
    <div className="h-16 bg-white dark:bg-secondary-800 border-b border-gray-200 dark:border-secondary-700 flex items-center justify-between px-8 shadow-sm">
      <div className="flex items-center gap-4">
        <button
          onClick={onMenuClick}
          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all md:hidden"
        >
          <Menu size={20} />
        </button>

        <div className="hidden md:flex items-center gap-2 bg-gray-50 dark:bg-secondary-700 rounded-lg px-4 py-2 w-96 border border-transparent focus-within:border-primary-500 focus-within:ring-2 focus-within:ring-primary-500/20 transition-all">
          <Search size={18} className="text-gray-400 flex-shrink-0" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search users, bookings, destinations..."
            className="bg-transparent outline-none flex-1 text-sm dark:text-gray-100 dark:placeholder-gray-400"
          />
          <kbd className="hidden lg:inline-flex items-center gap-0.5 rounded border border-gray-300 dark:border-secondary-600 bg-gray-100 dark:bg-secondary-600 px-1.5 py-0.5 text-[10px] font-mono text-gray-500 dark:text-gray-400 flex-shrink-0">
            <span className="text-xs">&#8984;</span>K
          </kbd>
        </div>
      </div>

      <div className="flex items-center gap-6">
        {/* Notifications */}
        <div className="relative" ref={notifMenuRef}>
          <button
            onClick={() => setShowNotifications(!showNotifications)}
            className="relative p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <Bell size={20} />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full border-2 border-white dark:border-secondary-800 px-1">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-96 bg-white dark:bg-secondary-800 rounded-lg shadow-lg border border-gray-200 dark:border-secondary-700 z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-secondary-700">
                <h3 className="text-sm font-semibold text-secondary-900 dark:text-white">
                  Notifications
                  {unreadCount > 0 && (
                    <span className="ml-2 text-xs font-normal bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-2 py-0.5 rounded-full">
                      {unreadCount} new
                    </span>
                  )}
                </h3>
                {unreadCount > 0 && (
                  <button
                    onClick={() => markAllReadMutation.mutate()}
                    disabled={markAllReadMutation.isPending}
                    className="text-xs text-primary-700 hover:text-primary-800 font-medium flex items-center gap-1"
                  >
                    <CheckCheck size={12} />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <Bell size={32} className="mx-auto text-gray-300 dark:text-secondary-600 mb-2" />
                    <p className="text-sm text-secondary-500 dark:text-gray-400">No notifications yet</p>
                  </div>
                ) : (
                  notifications.slice(0, 10).map((n) => (
                    <div
                      key={n.id}
                      onClick={() => handleNotificationClick(n)}
                      className={`px-4 py-3 cursor-pointer hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors flex items-start gap-3 group ${
                        !n.is_read
                          ? 'border-l-2 border-primary-500 bg-primary-50/50 dark:bg-primary-900/10'
                          : 'border-l-2 border-transparent'
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className={`text-sm truncate ${
                            !n.is_read
                              ? 'font-semibold text-secondary-900 dark:text-white'
                              : 'font-medium text-secondary-700 dark:text-gray-300'
                          }`}>
                            {n.title}
                          </p>
                          {getNotificationLink(n) && (
                            <ExternalLink size={12} className="text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity flex-shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-secondary-500 dark:text-gray-400 mt-0.5 line-clamp-2">
                          {n.message}
                        </p>
                        <p className="text-xs text-secondary-400 dark:text-gray-500 mt-1">
                          {timeAgo(n.created_at)}
                        </p>
                      </div>
                      {!n.is_read ? (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            markReadMutation.mutate(n.id)
                          }}
                          disabled={markReadMutation.isPending}
                          className="px-2 py-1 bg-primary-100 dark:bg-primary-900/30 text-primary-700 dark:text-primary-400 rounded text-xs font-medium hover:bg-primary-200 dark:hover:bg-primary-900/50 transition-colors flex-shrink-0"
                          title="Mark as read"
                        >
                          Mark read
                        </button>
                      ) : (
                        <Check size={14} className="text-green-500 flex-shrink-0" />
                      )}
                    </div>
                  ))
                )}
              </div>

              {notifications.length > 0 && (
                <div className="px-4 py-2.5 border-t border-gray-200 dark:border-secondary-700 text-center">
                  <button
                    onClick={() => {
                      navigate('/settings')
                      setShowNotifications(false)
                    }}
                    className="text-xs text-primary-700 hover:text-primary-800 font-medium"
                  >
                    Manage notification preferences
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Super User Mode Toggle */}
        {canEnableSuperUser && (
          <button
            onClick={toggleSuperUserMode}
            title={superUserMode ? 'Disable Super User mode' : 'Enable Super User mode'}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border ${
              superUserMode
                ? 'bg-amber-500 text-white border-amber-500 shadow-md shadow-amber-500/30'
                : 'bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/40'
            }`}
          >
            <Zap size={13} />
            {superUserMode ? 'Super User ON' : 'Super User'}
          </button>
        )}

        {/* Quick Dark Mode Toggle */}
        <button
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? (
            <Sun size={20} className="text-amber-400" />
          ) : (
            <Moon size={20} className="text-secondary-500" />
          )}
        </button>

        {/* Theme Switcher */}
        <div className="relative" ref={themeMenuRef}>
          <button
            onClick={() => setShowThemeMenu(!showThemeMenu)}
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all text-sm font-medium"
          >
            {theme.charAt(0).toUpperCase() + theme.slice(1)}
          </button>

          {showThemeMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-secondary-800 rounded-lg shadow-lg border border-gray-200 dark:border-secondary-700 z-50">
              {themes.map((t) => (
                <button
                  key={t}
                  onClick={() => {
                    setTheme(t)
                    setShowThemeMenu(false)
                  }}
                  className={`w-full text-left px-4 py-2 transition-all first:rounded-t-lg last:rounded-b-lg ${
                    theme === t
                      ? 'bg-primary-700 text-white'
                      : 'hover:bg-gray-100 dark:hover:bg-secondary-700'
                  }`}
                >
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* User Menu */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-3 p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            <img
              src={user?.avatar || `https://api.dicebear.com/7.x/avataaars/svg?seed=admin`}
              alt={`${user?.first_name} ${user?.last_name}`}
              className="w-8 h-8 rounded-full"
            />
            <div className="hidden sm:block text-left">
              <div className="text-sm font-semibold text-secondary-900 dark:text-gray-100">
                {user?.first_name} {user?.last_name}
              </div>
              <div className="text-xs text-secondary-500 dark:text-gray-400 capitalize">
                {user?.role}
              </div>
            </div>
          </button>

          {showUserMenu && (
            <div className="absolute right-0 mt-2 w-48 bg-white dark:bg-secondary-800 rounded-lg shadow-lg border border-gray-200 dark:border-secondary-700 z-50">
              <button
                onClick={() => {
                  navigate('/settings')
                  setShowUserMenu(false)
                }}
                className="w-full text-left px-4 py-3 flex items-center gap-2 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-t-lg transition-all"
              >
                <Settings size={16} />
                Settings
              </button>
              <button
                onClick={handleLogout}
                className="w-full text-left px-4 py-3 flex items-center gap-2 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-b-lg transition-all"
              >
                <LogOut size={16} />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
