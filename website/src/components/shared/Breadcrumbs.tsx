import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'

const routeLabels: Record<string, string> = {
  destinations: 'Destinations',
  booking: 'Booking',
  wallet: 'Wallet',
  savings: 'Savings',
  profile: 'Profile',
  guides: 'Guides',
  'ai-planner': 'AI Planner',
  'how-it-works': 'How It Works',
  about: 'About',
  community: 'Community',
  contact: 'Contact',
  notifications: 'Notifications',
}

interface BreadcrumbItem {
  label: string
  path: string
}

export function Breadcrumbs() {
  const location = useLocation()

  const segments = location.pathname.split('/').filter(Boolean)

  if (segments.length === 0) return null

  const crumbs: BreadcrumbItem[] = segments.map((segment, index) => {
    const path = '/' + segments.slice(0, index + 1).join('/')
    const label = routeLabels[segment] || decodeURIComponent(segment).replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    return { label, path }
  })

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm py-4">
      <Link
        to="/"
        className="flex items-center gap-1 text-gray-500 dark:text-gray-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
      >
        <Home className="w-4 h-4" />
        <span>Home</span>
      </Link>
      {crumbs.map((crumb, index) => {
        const isLast = index === crumbs.length - 1
        return (
          <span key={crumb.path} className="flex items-center gap-2">
            <ChevronRight className="w-4 h-4 text-gray-400 dark:text-gray-500" />
            {isLast ? (
              <span className="font-medium text-gray-900 dark:text-gray-100">
                {crumb.label}
              </span>
            ) : (
              <Link
                to={crumb.path}
                className="text-gray-500 dark:text-gray-400 hover:text-teal-600 dark:hover:text-teal-400 transition-colors"
              >
                {crumb.label}
              </Link>
            )}
          </span>
        )
      })}
    </nav>
  )
}
