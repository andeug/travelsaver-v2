import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import {
  TrendingUp,
  TrendingDown,
  Users,
  Briefcase,
  DollarSign,
  PiggyBank,
  MessageSquare,
  Zap,
  ArrowRight,
  Loader2,
} from 'lucide-react'
import { adminApi, bookingsApi, supportApi, analyticsApi } from '../services/api'

const fallbackRevenueData = [
  { month: 'Jan', revenue: 45000, target: 50000 },
  { month: 'Feb', revenue: 52000, target: 50000 },
  { month: 'Mar', revenue: 48000, target: 50000 },
  { month: 'Apr', revenue: 61000, target: 50000 },
  { month: 'May', revenue: 55000, target: 50000 },
  { month: 'Jun', revenue: 67000, target: 50000 },
  { month: 'Jul', revenue: 72000, target: 50000 },
  { month: 'Aug', revenue: 78000, target: 50000 },
  { month: 'Sep', revenue: 85000, target: 50000 },
  { month: 'Oct', revenue: 92000, target: 50000 },
  { month: 'Nov', revenue: 98000, target: 50000 },
  { month: 'Dec', revenue: 105000, target: 50000 },
]

const fallbackBookingTrends = [
  { week: 'W1', hotel: 245, flights: 320, car: 180 },
  { week: 'W2', hotel: 301, flights: 290, car: 210 },
  { week: 'W3', hotel: 245, flights: 340, car: 220 },
  { week: 'W4', hotel: 401, flights: 380, car: 280 },
  { week: 'W5', hotel: 315, flights: 350, car: 250 },
]

const topDestinations = [
  { name: 'Maasai Mara, Kenya', bookings: 312, percentage: 26 },
  { name: 'Zanzibar, Tanzania', bookings: 245, percentage: 21 },
  { name: 'Cape Town, South Africa', bookings: 198, percentage: 17 },
  { name: 'Victoria Falls, Zimbabwe', bookings: 156, percentage: 13 },
  { name: 'Serengeti, Tanzania', bookings: 134, percentage: 11 },
]

const SkeletonBlock = ({ className = '' }: { className?: string }) => (
  <div className={`animate-pulse bg-gray-200 dark:bg-secondary-700 rounded ${className}`} />
)

const SectionSpinner = () => (
  <div className="flex items-center justify-center py-8">
    <Loader2 size={24} className="animate-spin text-primary-700" />
  </div>
)

const KPICard = ({
  icon: Icon,
  label,
  value,
  change,
  isPositive,
  isLoading,
}: {
  icon: React.ComponentType<any>
  label: string
  value: string
  change: string
  isPositive: boolean
  isLoading?: boolean
}) => (
  <div className="card">
    <div className="flex items-start justify-between">
      <div>
        <p className="text-secondary-500 text-sm font-medium mb-2">{label}</p>
        {isLoading ? (
          <>
            <SkeletonBlock className="h-9 w-32 mb-2" />
            <SkeletonBlock className="h-4 w-24" />
          </>
        ) : (
          <>
            <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">{value}</h3>
            <div className="flex items-center gap-1 mt-2">
              {isPositive ? (
                <TrendingUp size={16} className="text-green-500" />
              ) : (
                <TrendingDown size={16} className="text-red-500" />
              )}
              <span
                className={`text-sm font-semibold ${
                  isPositive ? 'text-green-500' : 'text-red-500'
                }`}
              >
                {change}
              </span>
              <span className="text-secondary-500 text-sm">vs last month</span>
            </div>
          </>
        )}
      </div>
      <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
        <Icon size={24} className="text-primary-700" />
      </div>
    </div>
  </div>
)

function formatKES(amount: number | undefined | null): string {
  if (amount == null) return 'KES 0'
  if (amount >= 1_000_000) {
    return `KES ${(amount / 1_000_000).toFixed(1)}M`
  }
  return `KES ${amount.toLocaleString()}`
}

function formatChange(current: number | undefined, previous: number | undefined): { change: string; isPositive: boolean } {
  if (!current || !previous || previous === 0) return { change: '+0%', isPositive: true }
  const pct = ((current - previous) / previous) * 100
  const sign = pct >= 0 ? '+' : ''
  return { change: `${sign}${pct.toFixed(1)}%`, isPositive: pct >= 0 }
}

export default function DashboardPage() {
  const dashboardQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => adminApi.dashboard(),
  })

  const trendsQuery = useQuery({
    queryKey: ['analytics-trends'],
    queryFn: () => analyticsApi.trends(),
  })

  const bookingsQuery = useQuery({
    queryKey: ['recent-bookings'],
    queryFn: () => bookingsApi.list({ limit: 5, sort: '-created_at' }),
  })

  const ticketsQuery = useQuery({
    queryKey: ['recent-tickets'],
    queryFn: () => supportApi.tickets({ limit: 5, sort: '-created_at' }),
  })

  const insightsQuery = useQuery({
    queryKey: ['ai-insights'],
    queryFn: () => analyticsApi.insights(),
  })

  const dashboardData = dashboardQuery.data?.data ?? {}
  const totalUsers = dashboardData.total_users ?? 0
  const activeBookings = dashboardData.active_bookings ?? 0
  const revenueMtd = dashboardData.revenue_mtd ?? 0
  const savingsBalance = dashboardData.savings_balance ?? 0

  const prevUsers = dashboardData.prev_total_users
  const prevBookings = dashboardData.prev_active_bookings
  const prevRevenue = dashboardData.prev_revenue_mtd
  const prevSavings = dashboardData.prev_savings_balance

  const usersChange = formatChange(totalUsers, prevUsers)
  const bookingsChange = formatChange(activeBookings, prevBookings)
  const revenueChange = formatChange(revenueMtd, prevRevenue)
  const savingsChange = formatChange(savingsBalance, prevSavings)

  const trendsData = trendsQuery.data?.data ?? {}
  const revenueChartData = trendsData.revenue?.length ? trendsData.revenue : fallbackRevenueData
  const bookingTrendsData = trendsData.booking_trends?.length ? trendsData.booking_trends : fallbackBookingTrends

  const recentBookings = (() => {
    const raw = bookingsQuery.data?.data
    if (Array.isArray(raw)) return raw
    if (raw?.items && Array.isArray(raw.items)) return raw.items
    return []
  })()

  const supportTickets = (() => {
    const raw = ticketsQuery.data?.data
    if (Array.isArray(raw)) return raw
    if (raw?.items && Array.isArray(raw.items)) return raw.items
    return []
  })()

  const aiInsights = (() => {
    const raw = insightsQuery.data?.data
    if (Array.isArray(raw)) return raw
    if (raw?.items && Array.isArray(raw.items)) return raw.items
    return []
  })()

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div>
        <h1 className="text-4xl font-bold text-secondary-900 dark:text-white mb-2">
          Dashboard
        </h1>
        <p className="text-secondary-600 dark:text-gray-400">
          Welcome back! Here's your platform overview.
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <KPICard
          icon={Users}
          label="Total Users"
          value={totalUsers.toLocaleString()}
          change={usersChange.change}
          isPositive={usersChange.isPositive}
          isLoading={dashboardQuery.isLoading}
        />
        <KPICard
          icon={Briefcase}
          label="Active Bookings"
          value={activeBookings.toLocaleString()}
          change={bookingsChange.change}
          isPositive={bookingsChange.isPositive}
          isLoading={dashboardQuery.isLoading}
        />
        <KPICard
          icon={DollarSign}
          label="Revenue (MTD)"
          value={formatKES(revenueMtd)}
          change={revenueChange.change}
          isPositive={revenueChange.isPositive}
          isLoading={dashboardQuery.isLoading}
        />
        <KPICard
          icon={PiggyBank}
          label="Savings Balance"
          value={formatKES(savingsBalance)}
          change={savingsChange.change}
          isPositive={savingsChange.isPositive}
          isLoading={dashboardQuery.isLoading}
        />
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Chart */}
        <div className="card lg:col-span-2">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Revenue Trend
            </h3>
            <p className="text-secondary-500 text-sm">Last 12 months</p>
          </div>
          {trendsQuery.isLoading ? (
            <SectionSpinner />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={revenueChartData}>
                <defs>
                  <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f766e" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0f766e"
                  fillOpacity={1}
                  fill="url(#colorRevenue)"
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Top Destinations */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
            Top Destinations
          </h3>
          <div className="space-y-3">
            {topDestinations.map((dest) => (
              <div key={dest.name}>
                <div className="flex justify-between mb-1">
                  <span className="text-sm font-medium text-secondary-700 dark:text-gray-300">
                    {dest.name}
                  </span>
                  <span className="text-sm font-semibold text-primary-700">{dest.bookings}</span>
                </div>
                <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2">
                  <div
                    className="bg-primary-700 h-2 rounded-full transition-all"
                    style={{ width: `${dest.percentage * 4}%` }}
                  ></div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Booking Trends */}
      <div className="card">
        <div className="mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
            Booking Trends
          </h3>
          <p className="text-secondary-500 text-sm">This month by booking type</p>
        </div>
        {trendsQuery.isLoading ? (
          <SectionSpinner />
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={bookingTrendsData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="week" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="hotel" stackId="a" fill="#0f766e" radius={[8, 8, 0, 0]} />
              <Bar dataKey="flights" stackId="a" fill="#14b8a6" radius={[8, 8, 0, 0]} />
              <Bar dataKey="car" stackId="a" fill="#99f6e4" radius={[8, 8, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Bookings */}
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Recent Bookings
            </h3>
            <a href="/bookings" className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1">
              View All <ArrowRight size={16} />
            </a>
          </div>
          {bookingsQuery.isLoading ? (
            <SectionSpinner />
          ) : recentBookings.length === 0 ? (
            <p className="text-secondary-500 text-sm text-center py-4">No recent bookings found.</p>
          ) : (
            <div className="space-y-3">
              {recentBookings.map((booking: any) => (
                <div
                  key={booking.id}
                  className="flex items-center justify-between p-3 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-lg transition-all"
                >
                  <div>
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                      Booking #{booking.id}
                    </p>
                    <p className="text-xs text-secondary-500 dark:text-gray-400">
                      {booking.destination_id ?? booking.destination ?? 'Unknown destination'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                      KES {(booking.total_amount ?? 0).toLocaleString()}
                    </p>
                    <span
                      className={`badge text-xs ${
                        booking.status === 'confirmed'
                          ? 'badge-success'
                          : booking.status === 'pending'
                            ? 'badge-warning'
                            : 'badge-danger'
                      }`}
                    >
                      {(booking.status ?? 'unknown').charAt(0).toUpperCase() + (booking.status ?? 'unknown').slice(1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Support Tickets */}
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Support Tickets
            </h3>
            <a href="/support/tickets" className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1">
              View All <ArrowRight size={16} />
            </a>
          </div>
          {ticketsQuery.isLoading ? (
            <SectionSpinner />
          ) : supportTickets.length === 0 ? (
            <p className="text-secondary-500 text-sm text-center py-4">No recent tickets found.</p>
          ) : (
            <div className="space-y-3">
              {supportTickets.map((ticket: any) => (
                <div
                  key={ticket.id}
                  className="flex items-center justify-between p-3 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-lg transition-all"
                >
                  <div>
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm">
                      {ticket.user ?? ticket.user_id ?? `Ticket #${ticket.id}`}
                    </p>
                    <p className="text-xs text-secondary-500 dark:text-gray-400">
                      {ticket.issue ?? ticket.subject ?? ticket.title ?? 'No description'}
                    </p>
                  </div>
                  <div className="text-right">
                    <span
                      className={`badge text-xs ${
                        (ticket.priority ?? 'low') === 'high'
                          ? 'badge-danger'
                          : (ticket.priority ?? 'low') === 'medium'
                            ? 'badge-warning'
                            : 'badge-info'
                      }`}
                    >
                      {(ticket.priority ?? 'low').charAt(0).toUpperCase() + (ticket.priority ?? 'low').slice(1)}
                    </span>
                    <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">
                      {ticket.time ?? ticket.created_at ?? ''}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* AI Insights */}
      <div className="card">
        <div className="flex items-center gap-2 mb-6">
          <Zap size={24} className="text-accent-500" />
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">AI Insights</h3>
        </div>
        {insightsQuery.isLoading ? (
          <SectionSpinner />
        ) : aiInsights.length === 0 ? (
          <p className="text-secondary-500 text-sm text-center py-4">No insights available yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
            {aiInsights.map((insight: any, index: number) => (
              <div
                key={insight.id ?? index}
                className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:shadow-md dark:hover:bg-secondary-700 transition-all"
              >
                <h4 className="font-semibold text-secondary-900 dark:text-white text-sm mb-2">
                  {insight.title}
                </h4>
                <p className="text-xs text-secondary-600 dark:text-gray-400 mb-4">
                  {insight.description}
                </p>
                <button className="text-xs font-medium text-primary-700 hover:text-primary-800 flex items-center gap-1">
                  {insight.action ?? 'View details'} <ArrowRight size={12} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {[
          { title: 'Create Promotion', icon: '🎯', color: 'blue' },
          { title: 'Export Report', icon: '📊', color: 'green' },
          { title: 'Send Announcement', icon: '📢', color: 'orange' },
          { title: 'System Settings', icon: '⚙️', color: 'purple' },
        ].map((action, i) => (
          <button
            key={i}
            className="card text-center hover:shadow-lg transition-all group"
          >
            <div className="text-4xl mb-3">{action.icon}</div>
            <p className="font-semibold text-secondary-900 dark:text-white text-sm">
              {action.title}
            </p>
          </button>
        ))}
      </div>
    </div>
  )
}
