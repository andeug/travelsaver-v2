import React from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  Briefcase,
  PiggyBank,
  Wallet,
  BookOpen,
  MapPin,
  Ticket,
  HelpCircle,
  MessageCircle,
  BarChart3,
  Brain,
  Settings,
  Users2,
  FileText,
  Image,
  Menu,
  X,
  FileBarChart,
} from 'lucide-react'

interface SidebarProps {
  open: boolean
  onToggle: () => void
}

export default function Sidebar({ open, onToggle }: SidebarProps) {
  const location = useLocation()

  const isActive = (path: string) => {
    return location.pathname.startsWith(path)
  }

  const NavItem = ({
    to,
    icon: Icon,
    label,
  }: {
    to: string
    icon: React.ComponentType<any>
    label: string
  }) => {
    const active = isActive(to)
    return (
      <Link
        to={to}
        className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 ${
          active
            ? 'bg-primary-700 text-white shadow-md'
            : 'text-secondary-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-secondary-800'
        }`}
      >
        <Icon size={20} />
        <span className={`font-medium ${!open && 'hidden'}`}>{label}</span>
      </Link>
    )
  }

  return (
    <>
      <aside
        className={`${
          open ? 'w-64' : 'w-20'
        } bg-white dark:bg-secondary-800 border-r border-gray-200 dark:border-secondary-700 flex flex-col transition-all duration-300 overflow-hidden`}
      >
        <div className="flex items-center justify-between h-16 px-4 border-b border-gray-200 dark:border-secondary-700">
          {open && (
            <h1 className="text-xl font-bold text-primary-700">TravelSaver</h1>
          )}
          <button
            onClick={onToggle}
            className="p-2 hover:bg-gray-100 dark:hover:bg-secondary-700 rounded-lg transition-all"
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto p-4 space-y-1">
          {/* Dashboard */}
          <div>
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                Main
              </h2>
            )}
            <NavItem to="/dashboard" icon={LayoutDashboard} label="Dashboard" />
          </div>

          {/* Users */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                Management
              </h2>
            )}
            <NavItem to="/users" icon={Users} label="Users" />
            <NavItem to="/bookings" icon={Briefcase} label="Bookings" />
            <NavItem to="/savings" icon={PiggyBank} label="Savings" />
            <NavItem to="/wallet" icon={Wallet} label="Wallet" />
          </div>

          {/* Content */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                Content
              </h2>
            )}
            <NavItem to="/guides" icon={BookOpen} label="Guides" />
            <NavItem to="/destinations" icon={MapPin} label="Destinations" />
          </div>

          {/* Support */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                Support
              </h2>
            )}
            <NavItem to="/support/tickets" icon={Ticket} label="Tickets" />
            <NavItem to="/support/faq" icon={HelpCircle} label="FAQ" />
            <NavItem to="/support/chat" icon={MessageCircle} label="Chat" />
          </div>

          {/* Analytics & AI */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                Intelligence
              </h2>
            )}
            <NavItem to="/analytics" icon={BarChart3} label="Analytics" />
            <NavItem to="/ai/insights" icon={Brain} label="AI Insights" />
            <NavItem to="/ai/config" icon={Brain} label="AI Config" />
          </div>

          {/* CMS */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                Content
              </h2>
            )}
            <NavItem to="/cms/pages" icon={FileText} label="Pages" />
            <NavItem to="/cms/media" icon={Image} label="Media" />
          </div>

          {/* Community */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                Community
              </h2>
            )}
            <NavItem to="/community" icon={Users2} label="Moderation" />
          </div>

          {/* System */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                System
              </h2>
            )}
            <NavItem to="/partners" icon={Users} label="Partners" />
            <NavItem to="/reports" icon={FileBarChart} label="Reports" />
            <NavItem to="/settings" icon={Settings} label="Settings" />
          </div>
        </nav>

        {open && (
          <div className="p-4 border-t border-gray-200 dark:border-secondary-700">
            <div className="text-xs text-secondary-500">
              <p>TravelSaver V2</p>
              <p>Admin Portal v2.0.0</p>
            </div>
          </div>
        )}
      </aside>
    </>
  )
}
