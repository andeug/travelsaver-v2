import { Link, useLocation } from 'react-router-dom'
import { ChevronRight, LayoutDashboard } from 'lucide-react'

const routeLabels: Record<string, string> = {
  dashboard: 'Dashboard',
  users: 'Users',
  bookings: 'Bookings',
  savings: 'Savings',
  wallet: 'Wallet',
  guides: 'Guides',
  destinations: 'Destinations',
  support: 'Support',
  tickets: 'Tickets',
  faq: 'FAQ',
  chat: 'Live Chat',
  analytics: 'Analytics',
  ai: 'AI',
  insights: 'Insights',
  config: 'Config',
  cms: 'CMS',
  pages: 'Pages',
  media: 'Media',
  community: 'Community',
  settings: 'Settings',
  reports: 'Reports',
}

interface BreadcrumbItem {
  label: string
  path: string
}

export default function Breadcrumbs() {
  const location = useLocation()

  const segments = location.pathname.split('/').filter(Boolean)

  if (segments.length === 0 || (segments.length === 1 && segments[0] === 'dashboard')) {
    return null
  }

  const crumbs: BreadcrumbItem[] = segments.map((segment, index) => {
    const path = '/' + segments.slice(0, index + 1).join('/')
    const label = routeLabels[segment] || decodeURIComponent(segment).replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    return { label, path }
  })

  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm mb-6">
      <Link
        to="/dashboard"
        className="flex items-center gap-1 text-gray-500 dark:text-gray-400 hover:text-primary-700 dark:hover:text-primary-400 transition-colors"
      >
        <LayoutDashboard className="w-4 h-4" />
        <span>Dashboard</span>
      </Link>
      {crumbs
        .filter(c => c.path !== '/dashboard')
        .map((crumb, index, arr) => {
          const isLast = index === arr.length - 1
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
                  className="text-gray-500 dark:text-gray-400 hover:text-primary-700 dark:hover:text-primary-400 transition-colors"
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
