import React, { useState, useEffect, useCallback } from 'react'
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
  Shield,
} from 'lucide-react'
import { supportApi, communityApi } from '../../services/api'

interface SidebarProps {
  open: boolean
  onToggle: () => void
}

interface BadgeCounts {
  openTickets: number
  flaggedContent: number
  waitingChats: number
}

export default function Sidebar({ open, onToggle }: SidebarProps) {
  const location = useLocation()
  const [badges, setBadges] = useState<BadgeCounts>({
    openTickets: 0,
    flaggedContent: 0,
    waitingChats: 0,
  })

  const fetchBadgeCounts = useCallback(async () => {
    try {
      const [ticketsRes, postsRes, chatsRes] = await Promise.allSettled([
        supportApi.tickets({ status: 'open', limit: 1 }),
        communityApi.posts({ status: 'flagged', limit: 1 }),
        supportApi.chatSessions({ status: 'waiting', limit: 1 }),
      ])

      setBadges({
        openTickets:
          ticketsRes.status === 'fulfilled'
            ? ticketsRes.value.data?.total ?? ticketsRes.value.data?.data?.length ?? 0
            : 0,
        flaggedContent:
          postsRes.status === 'fulfilled'
            ? postsRes.value.data?.total ?? postsRes.value.data?.data?.length ?? 0
            : 0,
        waitingChats:
          chatsRes.status === 'fulfilled'
            ? chatsRes.value.data?.total ?? chatsRes.value.data?.data?.length ?? 0
            : 0,
      })
    } catch {
      // Silently fail - badges are not critical
    }
  }, [])

  useEffect(() => {
    fetchBadgeCounts()
    const interval = setInterval(fetchBadgeCounts, 30_000)
    return () => clearInterval(interval)
  }, [fetchBadgeCounts])

  const isActive = (path: string) => {
    return location.pathname.startsWith(path)
  }

  const NavItem = ({
    to,
    icon: Icon,
    label,
    badge,
    pulseDot,
  }: {
    to: string
    icon: React.ComponentType<any>
    label: string
    badge?: number
    pulseDot?: boolean
  }) => {
    const active = isActive(to)
    return (
      <Link
        to={to}
        title={!open ? label : undefined}
        className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-all duration-200 relative group ${
          active
            ? 'bg-primary-700/10 dark:bg-primary-700/20 text-primary-700 dark:text-primary-400 font-semibold shadow-sm'
            : 'text-secondary-700 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-secondary-800'
        }`}
      >
        {/* Stripe-style left accent bar for active item */}
        {active && (
          <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-primary-700 dark:bg-primary-400 rounded-r-full" />
        )}
        <div className="relative">
          <Icon size={20} className={active ? 'text-primary-700 dark:text-primary-400' : ''} />
          {pulseDot && !open && (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-red-500 rounded-full animate-pulse" />
          )}
        </div>
        <span className={`font-medium flex-1 ${!open && 'hidden'}`}>{label}</span>
        {open && badge != null && badge > 0 && (
          <span className={`min-w-[20px] h-5 flex items-center justify-center rounded-full text-xs font-bold px-1.5 ${
            active
              ? 'bg-primary-700 text-white'
              : 'bg-red-500 text-white'
          }`}>
            {badge > 99 ? '99+' : badge}
          </span>
        )}
        {open && pulseDot && (
          <span className="relative flex h-2.5 w-2.5">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500" />
          </span>
        )}
        {!open && badge != null && badge > 0 && !pulseDot && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] flex items-center justify-center rounded-full text-[10px] font-bold bg-red-500 text-white px-1">
            {badge > 99 ? '99+' : badge}
          </span>
        )}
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
            <NavItem to="/support/tickets" icon={Ticket} label="Tickets" badge={badges.openTickets} />
            <NavItem to="/support/faq" icon={HelpCircle} label="FAQ" />
            <NavItem to="/support/chat" icon={MessageCircle} label="Live Chat" pulseDot={badges.waitingChats > 0} />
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
                CMS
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
            <NavItem to="/community" icon={Users2} label="Moderation" badge={badges.flaggedContent} />
          </div>

          {/* System */}
          <div className="mt-6">
            {open && (
              <h2 className="text-xs font-semibold text-secondary-500 px-4 py-2 uppercase">
                System
              </h2>
            )}
            <NavItem to="/partners" icon={Users} label="Partners" />
            <NavItem to="/insurance" icon={Shield} label="Insurance" />
            <NavItem to="/interactions" icon={MessageCircle} label="Interactions" />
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
