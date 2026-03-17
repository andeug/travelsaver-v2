import { useState, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Home, ArrowRight, Search, MapPin, BookOpen, PiggyBank, Compass } from 'lucide-react'

export function NotFound() {
  const navigate = useNavigate()
  const [searchQuery, setSearchQuery] = useState('')

  const handleSearch = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault()
      if (searchQuery.trim()) {
        navigate(`/destinations?search=${encodeURIComponent(searchQuery.trim())}`)
      }
    },
    [searchQuery, navigate]
  )

  const popularPages = [
    { name: 'Destinations', path: '/destinations', icon: MapPin, description: 'Explore amazing places' },
    { name: 'Travel Guides', path: '/guides', icon: BookOpen, description: 'Expert local guides' },
    { name: 'Savings', path: '/savings', icon: PiggyBank, description: 'Start saving for trips' },
    { name: 'AI Planner', path: '/ai-planner', icon: Compass, description: 'Plan with AI' },
  ]

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 flex items-center justify-center px-4 py-16 transition-colors">
      <div className="max-w-2xl w-full text-center">
        {/* Animated illustration */}
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5 }}
          className="relative mb-8"
        >
          {/* Floating clouds */}
          <motion.div
            animate={{ x: [0, 20, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute top-4 left-1/4 text-4xl opacity-40"
          >
            <svg width="60" height="30" viewBox="0 0 60 30" className="text-gray-300 dark:text-gray-600">
              <ellipse cx="30" cy="20" rx="28" ry="10" fill="currentColor" />
              <ellipse cx="20" cy="14" rx="16" ry="10" fill="currentColor" />
              <ellipse cx="38" cy="12" rx="14" ry="10" fill="currentColor" />
            </svg>
          </motion.div>
          <motion.div
            animate={{ x: [0, -15, 0] }}
            transition={{ duration: 5, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
            className="absolute top-0 right-1/4 text-4xl opacity-30"
          >
            <svg width="48" height="24" viewBox="0 0 48 24" className="text-gray-300 dark:text-gray-600">
              <ellipse cx="24" cy="16" rx="22" ry="8" fill="currentColor" />
              <ellipse cx="16" cy="10" rx="14" ry="8" fill="currentColor" />
              <ellipse cx="30" cy="9" rx="12" ry="8" fill="currentColor" />
            </svg>
          </motion.div>

          {/* 404 text */}
          <motion.h1
            initial={{ y: -30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.2, duration: 0.6 }}
            className="text-[10rem] sm:text-[12rem] font-extrabold leading-none text-transparent bg-clip-text bg-gradient-to-r from-teal-500 to-emerald-500 dark:from-teal-400 dark:to-emerald-400 select-none"
          >
            404
          </motion.h1>

          {/* Animated plane */}
          <motion.div
            animate={{
              x: [-120, 120],
              y: [0, -15, 0, 10, 0],
            }}
            transition={{
              x: { duration: 4, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' },
              y: { duration: 2, repeat: Infinity, ease: 'easeInOut' },
            }}
            className="absolute top-12 left-1/2"
          >
            <span className="text-3xl" role="img" aria-label="airplane">
              <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-teal-500 dark:text-teal-400">
                <path d="M17.8 19.2L16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
              </svg>
            </span>
          </motion.div>
        </motion.div>

        {/* Text */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3, duration: 0.5 }}
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-gray-800 dark:text-gray-100 mb-4">
            Page Not Found
          </h2>
          <p className="text-lg text-gray-600 dark:text-gray-400 mb-8 max-w-md mx-auto">
            Looks like this page took a detour. Let us help you find your way back to your next adventure.
          </p>
        </motion.div>

        {/* Search bar */}
        <motion.form
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4, duration: 0.5 }}
          onSubmit={handleSearch}
          className="max-w-md mx-auto mb-10"
        >
          <div className="relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search for destinations, guides..."
              className="w-full pl-12 pr-4 py-3 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent shadow-sm"
            />
            <button
              type="submit"
              className="absolute right-2 top-1/2 -translate-y-1/2 px-4 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-sm font-medium transition-colors"
            >
              Search
            </button>
          </div>
        </motion.form>

        {/* Action buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5, duration: 0.5 }}
          className="flex flex-col sm:flex-row gap-4 justify-center mb-12"
        >
          <Link
            to="/"
            className="btn-primary flex items-center justify-center gap-2"
          >
            <Home className="w-5 h-5" />
            Go Home
          </Link>
          <Link
            to="/destinations"
            className="btn-secondary flex items-center justify-center gap-2"
          >
            Explore Destinations
            <ArrowRight className="w-5 h-5" />
          </Link>
        </motion.div>

        {/* Popular pages grid */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6, duration: 0.5 }}
        >
          <h3 className="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-4">
            Popular Pages
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {popularPages.map((page, index) => (
              <motion.div
                key={page.path}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.7 + index * 0.1, duration: 0.4 }}
              >
                <Link
                  to={page.path}
                  className="flex flex-col items-center gap-2 p-4 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 hover:border-teal-300 dark:hover:border-teal-600 hover:shadow-md transition-all group"
                >
                  <page.icon className="w-6 h-6 text-teal-600 dark:text-teal-400 group-hover:scale-110 transition-transform" />
                  <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{page.name}</span>
                  <span className="text-xs text-gray-500 dark:text-gray-400">{page.description}</span>
                </Link>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  )
}
