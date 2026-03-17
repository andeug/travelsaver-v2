import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { Search, Bell, Menu, LogOut, Settings, Moon, Sun } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import type { Theme } from '../../contexts/ThemeContext'

interface TopBarProps {
  onMenuClick: () => void
  searchFocusTrigger?: number
}

export default function TopBar({ onMenuClick, searchFocusTrigger }: TopBarProps) {
  const { user, logout } = useAuth()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const [showUserMenu, setShowUserMenu] = useState(false)
  const [showThemeMenu, setShowThemeMenu] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const userMenuRef = useRef<HTMLDivElement>(null)
  const themeMenuRef = useRef<HTMLDivElement>(null)
  const notifMenuRef = useRef<HTMLDivElement>(null)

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
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full border-2 border-white dark:border-secondary-800"></span>
          </button>

          {showNotifications && (
            <div className="absolute right-0 mt-2 w-80 bg-white dark:bg-secondary-800 rounded-lg shadow-lg border border-gray-200 dark:border-secondary-700 z-50 overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-gray-200 dark:border-secondary-700">
                <h3 className="text-sm font-semibold text-secondary-900 dark:text-white">Notifications</h3>
                <button className="text-xs text-primary-700 hover:text-primary-800 font-medium">Mark all read</button>
              </div>
              <div className="max-h-64 overflow-y-auto">
                <div className="px-4 py-3 hover:bg-gray-50 dark:hover:bg-secondary-700 border-l-2 border-primary-500 bg-primary-50/50 dark:bg-primary-900/10 transition-colors">
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">New booking received</p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-0.5">A new hotel booking was placed just now</p>
                  <p className="text-xs text-secondary-400 dark:text-gray-500 mt-1">Just now</p>
                </div>
                <div className="px-4 py-3 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors">
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">Support ticket escalated</p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-0.5">Ticket #1234 has been escalated to high priority</p>
                  <p className="text-xs text-secondary-400 dark:text-gray-500 mt-1">5 min ago</p>
                </div>
                <div className="px-4 py-3 hover:bg-gray-50 dark:hover:bg-secondary-700 transition-colors">
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">System health check passed</p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400 mt-0.5">All services are operating normally</p>
                  <p className="text-xs text-secondary-400 dark:text-gray-500 mt-1">1 hour ago</p>
                </div>
              </div>
              <div className="px-4 py-2.5 border-t border-gray-200 dark:border-secondary-700 text-center">
                <button className="text-xs text-primary-700 hover:text-primary-800 font-medium">View all notifications</button>
              </div>
            </div>
          )}
        </div>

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
              <button className="w-full text-left px-4 py-3 flex items-center gap-2 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-t-lg transition-all">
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
