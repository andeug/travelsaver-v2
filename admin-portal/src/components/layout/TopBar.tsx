import { useState, useEffect, useRef } from 'react'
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
  const searchInputRef = useRef<HTMLInputElement>(null)

  // Focus search input when triggered by keyboard shortcut
  useEffect(() => {
    if (searchFocusTrigger && searchFocusTrigger > 0) {
      searchInputRef.current?.focus()
    }
  }, [searchFocusTrigger])

  // Listen for close-all-modals event (from Escape key)
  useEffect(() => {
    const handleCloseModals = () => {
      setShowUserMenu(false)
      setShowThemeMenu(false)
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

        <div className="hidden md:flex items-center gap-2 bg-gray-50 dark:bg-secondary-700 rounded-lg px-4 py-2 w-80">
          <Search size={18} className="text-gray-400" />
          <input
            ref={searchInputRef}
            type="text"
            placeholder="Search users, bookings, destinations... (Ctrl+K)"
            className="bg-transparent outline-none flex-1 text-sm dark:text-gray-100 dark:placeholder-gray-400"
          />
        </div>
      </div>

      <div className="flex items-center gap-6">
        {/* Notifications */}
        <div className="relative">
          <button className="relative p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all">
            <Bell size={20} />
            <span className="absolute top-1 right-1 w-2.5 h-2.5 bg-red-500 rounded-full"></span>
          </button>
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
        <div className="relative">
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
        <div className="relative">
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
