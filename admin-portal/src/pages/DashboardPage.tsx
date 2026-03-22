import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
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
  Wallet,
  Zap,
  ArrowRight,
  Loader2,
  Plus,
  MapPin,
  FileText,
  Activity,
  CheckCircle,
  AlertCircle,
  Clock,
  Server,
  Database,
  Cpu,
  Wifi,
  RefreshCw,
  Globe,
  BarChart3,
  BarChart2,
} from 'lucide-react'
import { format, formatDistanceToNow } from 'date-fns'
import { adminApi, bookingsApi, supportApi, analyticsApi, destinationsApi, interactionsApi } from '../services/api'

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

function formatKES(amount: number | undefined | null): string {
  if (amount == null) return 'KES 0'
  if (amount >= 1_000_000) return `KES ${(amount / 1_000_000).toFixed(1)}M`
  if (amount >= 1_000) return `KES ${(amount / 1_000).toFixed(1)}K`
  return `KES ${amount.toLocaleString()}`
}

function formatChange(
  current: number | undefined,
  previous: number | undefined,
): { change: string; isPositive: boolean } {
  if (!current || !previous || previous === 0) return { change: '+0%', isPositive: true }
  const pct = ((current - previous) / previous) * 100
  const sign = pct >= 0 ? '+' : ''
  return { change: `${sign}${pct.toFixed(1)}%`, isPositive: pct >= 0 }
}

function timeAgo(dateStr: string): string {
  if (!dateStr) return ''
  try {
    return formatDistanceToNow(new Date(dateStr), { addSuffix: true })
  } catch {
    return ''
  }
}

/* ------------------------------------------------------------------ */
/*  Skeleton / Spinner                                                 */
/* ------------------------------------------------------------------ */

const SkeletonBlock = ({ className = '' }: { className?: string }) => (
  <div className={`animate-pulse bg-gray-200 dark:bg-secondary-700 rounded ${className}`} />
)

const SectionSpinner = () => (
  <div className="flex items-center justify-center py-8">
    <Loader2 size={24} className="animate-spin text-primary-700" />
  </div>
)

const EmptyChartState = ({ message = 'No data yet' }: { message?: string }) => (
  <div className="flex flex-col items-center justify-center py-12 text-center">
    <BarChart2 size={40} className="text-secondary-300 dark:text-secondary-600 mb-3" />
    <p className="text-secondary-500 dark:text-gray-400 font-medium">{message}</p>
    <p className="text-secondary-400 dark:text-gray-500 text-sm mt-1">Data will appear once the platform is connected</p>
  </div>
)

/* ------------------------------------------------------------------ */
/*  KPI Card                                                           */
/* ------------------------------------------------------------------ */

const KPICard = ({
  icon: Icon,
  label,
  value,
  subValue,
  change,
  isPositive,
  isLoading,
  color = 'primary',
  onClick,
}: {
  icon: React.ComponentType<any>
  label: string
  value: string
  subValue?: string
  change: string
  isPositive: boolean
  isLoading?: boolean
  color?: 'primary' | 'blue' | 'green' | 'amber' | 'purple'
  onClick?: () => void
}) => {
  const bgMap: Record<string, string> = {
    primary: 'bg-primary-100 dark:bg-primary-900/30',
    blue: 'bg-blue-100 dark:bg-blue-900/30',
    green: 'bg-green-100 dark:bg-green-900/30',
    amber: 'bg-amber-100 dark:bg-amber-900/30',
    purple: 'bg-purple-100 dark:bg-purple-900/30',
  }
  const iconColorMap: Record<string, string> = {
    primary: 'text-primary-700',
    blue: 'text-blue-600',
    green: 'text-green-600',
    amber: 'text-amber-600',
    purple: 'text-purple-600',
  }
  const borderColorMap: Record<string, string> = {
    primary: 'border-l-primary-600',
    blue: 'border-l-blue-500',
    green: 'border-l-green-500',
    amber: 'border-l-amber-500',
    purple: 'border-l-purple-500',
  }
  return (
    <div
      className={`card hover:shadow-lg transition-all border-l-4 ${borderColorMap[color]} ${onClick ? 'cursor-pointer hover:-translate-y-0.5' : ''}`}
      onClick={onClick}
      {...(onClick ? {
        role: 'button',
        tabIndex: 0,
        'aria-label': `${label}: ${value}. ${change} vs last month`,
        onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick() } },
      } : {})}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">{label}</p>
          {isLoading ? (
            <>
              <SkeletonBlock className="h-9 w-32 mb-2" />
              <SkeletonBlock className="h-4 w-24" />
            </>
          ) : (
            <>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white truncate">{value}</h3>
              {subValue && (
                <p className="text-xs text-secondary-500 dark:text-gray-400 mt-1">{subValue}</p>
              )}
              <div className="flex items-center gap-1 mt-2">
                {isPositive ? (
                  <TrendingUp size={14} className="text-green-500" />
                ) : (
                  <TrendingDown size={14} className="text-red-500" />
                )}
                <span className={`text-sm font-semibold ${isPositive ? 'text-green-500' : 'text-red-500'}`}>
                  {change}
                </span>
                <span className="text-secondary-500 dark:text-gray-400 text-xs">vs last month</span>
              </div>
            </>
          )}
        </div>
        <div className={`p-3 rounded-lg flex-shrink-0 ${bgMap[color]}`}>
          <Icon size={24} className={iconColorMap[color]} />
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Pie Chart Colors                                                   */
/* ------------------------------------------------------------------ */

const PIE_COLORS = ['#0f766e', '#14b8a6', '#f59e0b', '#ef4444', '#6366f1', '#8b5cf6']

/* ------------------------------------------------------------------ */
/*  System Health Indicator                                            */
/* ------------------------------------------------------------------ */

const HealthIndicator = ({
  icon: Icon,
  label,
  status,
  detail,
}: {
  icon: React.ComponentType<any>
  label: string
  status: 'healthy' | 'warning' | 'critical'
  detail: string
}) => {
  const colors = {
    healthy: 'text-green-500',
    warning: 'text-amber-500',
    critical: 'text-red-500',
  }
  const bgColors = {
    healthy: 'bg-green-50 dark:bg-green-900/20',
    warning: 'bg-amber-50 dark:bg-amber-900/20',
    critical: 'bg-red-50 dark:bg-red-900/20',
  }
  const dotColors = {
    healthy: 'bg-green-500',
    warning: 'bg-amber-500',
    critical: 'bg-red-500',
  }
  return (
    <div className={`flex items-center gap-3 p-3 rounded-lg ${bgColors[status]}`}>
      <Icon size={18} className={colors[status]} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-secondary-900 dark:text-white">{label}</p>
        <p className="text-xs text-secondary-500 dark:text-gray-400">{detail}</p>
      </div>
      <div className="flex items-center gap-1.5">
        <div className={`w-2 h-2 rounded-full ${dotColors[status]} animate-pulse`} />
        <span className={`text-xs font-medium capitalize ${colors[status]}`}>{status}</span>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Live Clock                                                         */
/* ------------------------------------------------------------------ */

function LiveClock() {
  const [now, setNow] = useState(new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])
  return (
    <div className="text-right">
      <p className="text-sm font-semibold text-secondary-900 dark:text-white">
        {format(now, 'h:mm:ss a')}
      </p>
      <p className="text-xs text-secondary-500 dark:text-gray-400">
        {format(now, 'EEEE, MMM d, yyyy')}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Dashboard                                                     */
/* ------------------------------------------------------------------ */

export default function DashboardPage() {
  const [revenuePeriod, setRevenuePeriod] = useState<'today' | '7d' | '30d' | '90d'>('30d')
  const [showComparison, setShowComparison] = useState(false)
  const navigate = useNavigate()

  /* ---- Queries ---- */
  const dashboardQuery = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: () => adminApi.dashboard(),
    refetchInterval: 300_000, // refresh every 5 min
  })

  const trendsQuery = useQuery({
    queryKey: ['analytics-trends', revenuePeriod],
    queryFn: () => analyticsApi.trends({ period: revenuePeriod }),
  })

  const bookingsQuery = useQuery({
    queryKey: ['recent-bookings-dash'],
    queryFn: () => bookingsApi.list({ limit: 10, sort: '-created_at' }),
  })

  const ticketsQuery = useQuery({
    queryKey: ['recent-tickets-dash'],
    queryFn: () => supportApi.tickets({ limit: 5, status: 'open', sort: '-created_at' }),
  })

  const insightsQuery = useQuery({
    queryKey: ['ai-insights'],
    queryFn: () => analyticsApi.insights(),
  })

  const topDestsQuery = useQuery({
    queryKey: ['top-destinations'],
    queryFn: () => destinationsApi.list({ limit: 5, sort_by: 'popularity' }),
  })

  const systemQuery = useQuery({
    queryKey: ['system-status'],
    queryFn: () => adminApi.status(),
    refetchInterval: 60_000,
  })

  const healthQuery = useQuery({
    queryKey: ['health-check'],
    queryFn: () => adminApi.health(),
    refetchInterval: 60_000,
  })

  const contactsQuery = useQuery({
    queryKey: ['dashboard-contacts'],
    queryFn: () => interactionsApi.contactSubmissions({ limit: 5 }),
  })
  const subsQuery = useQuery({
    queryKey: ['dashboard-subscribers'],
    queryFn: () => interactionsApi.subscribers({ limit: 5 }),
  })

  /* ---- Data extraction ---- */
  const dd = dashboardQuery.data?.data ?? ({} as any)
  const totalUsers = dd.total_users ?? 0
  const activeBookings = dd.active_bookings ?? 0
  const revenueMtd = dd.revenue_mtd ?? 0
  const revenueToday = dd.revenue_today ?? 0
  const revenueWeek = dd.revenue_week ?? 0
  const savingsBalance = dd.savings_balance ?? 0
  const walletBalance = dd.wallet_balance ?? 0
  const conversionRate = dd.conversion_rate ?? 0

  const usersChange = formatChange(totalUsers, dd.prev_total_users)
  const bookingsChange = formatChange(activeBookings, dd.prev_active_bookings)
  const revenueChange = formatChange(revenueMtd, dd.prev_revenue_mtd)
  const savingsChange = formatChange(savingsBalance, dd.prev_savings_balance)

  const trendsData = trendsQuery.data?.data ?? ({} as any)
  const revenueChartData: any[] = Array.isArray(trendsData.revenue) && trendsData.revenue.length ? trendsData.revenue : []
  const bookingTrendsData: any[] = Array.isArray(trendsData.booking_trends) && trendsData.booking_trends.length ? trendsData.booking_trends : []
  const userGrowthData: any[] = Array.isArray(trendsData.user_growth) && trendsData.user_growth.length ? trendsData.user_growth : []

  const recentBookings = extractArray(bookingsQuery.data?.data)
  const supportTickets = extractArray(ticketsQuery.data?.data)
  const aiInsights = extractArray(insightsQuery.data?.data)

  const topDests = (() => {
    const raw = topDestsQuery.data?.data
    return Array.isArray(raw) ? raw : raw?.items ?? []
  })()

  const systemStatus = systemQuery.data?.data ?? ({} as any)
  const healthData = healthQuery.data?.data ?? ({} as any)

  /* ---- Booking status distribution for pie chart ---- */
  const bookingStatusDist = (() => {
    const all = extractArray(bookingsQuery.data?.data)
    const counts: Record<string, number> = {}
    all.forEach((b: any) => {
      const s = b.status || 'unknown'
      counts[s] = (counts[s] || 0) + 1
    })
    return Object.entries(counts).map(([name, value]) => ({ name: capitalize(name), value }))
  })()

  /* ---- Revenue summary for the selected period ---- */
  const periodRevenue = revenueChartData.reduce((sum: number, d: any) => sum + (d.revenue ?? 0), 0)

  const handleRefresh = () => {
    dashboardQuery.refetch()
    trendsQuery.refetch()
    bookingsQuery.refetch()
    ticketsQuery.refetch()
    insightsQuery.refetch()
    topDestsQuery.refetch()
    systemQuery.refetch()
    healthQuery.refetch()
    contactsQuery.refetch()
    subsQuery.refetch()
  }

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-secondary-900 dark:text-white mb-1">Dashboard</h1>
          <p className="text-secondary-500 dark:text-gray-400 text-sm">
            Your platform overview at a glance. Data refreshes every 5 minutes.
          </p>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={handleRefresh}
            disabled={dashboardQuery.isFetching}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 hover:text-secondary-700 disabled:opacity-50"
            title="Refresh data"
          >
            <RefreshCw size={18} className={dashboardQuery.isFetching ? 'animate-spin' : ''} />
          </button>
          <LiveClock />
        </div>
      </div>

      {/* Dashboard Time Range Selector */}
      <div className="flex items-center gap-3 flex-wrap">
        <Clock size={16} className="text-secondary-500 dark:text-gray-400" />
        <span className="text-sm font-medium text-secondary-700 dark:text-gray-300">Stats Period:</span>
        <div className="flex bg-gray-100 dark:bg-secondary-700 rounded-lg p-0.5">
          {([
            { key: 'today' as const, label: 'Today' },
            { key: '7d' as const, label: '7 Days' },
            { key: '30d' as const, label: '30 Days' },
            { key: '90d' as const, label: '90 Days' },
          ]).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setRevenuePeriod(key)}
              className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                revenuePeriod === key
                  ? 'bg-white dark:bg-secondary-600 text-secondary-900 dark:text-white shadow-sm'
                  : 'text-secondary-500 dark:text-gray-400 hover:text-secondary-700 dark:hover:text-gray-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Error Banner */}
      {dashboardQuery.isError && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800" role="alert">
          <AlertCircle size={20} className="text-red-500 flex-shrink-0" />
          <div className="flex-1">
            <p className="text-sm font-semibold text-red-700 dark:text-red-400">Failed to load dashboard data</p>
            <p className="text-xs text-red-600 dark:text-red-400/80 mt-0.5">
              {(dashboardQuery.error as Error)?.message || 'An unexpected error occurred. Please try again.'}
            </p>
          </div>
          <button
            onClick={() => dashboardQuery.refetch()}
            className="px-3 py-1.5 bg-red-100 dark:bg-red-800 text-red-700 dark:text-red-200 text-sm font-medium rounded-md hover:bg-red-200 dark:hover:bg-red-700 transition-colors"
          >
            Retry
          </button>
        </div>
      )}

      {/* KPI Cards - 6 cards in 3x2 grid for better readability */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <KPICard
          icon={Users}
          label="Total Users"
          value={totalUsers.toLocaleString()}
          change={usersChange.change}
          isPositive={usersChange.isPositive}
          isLoading={dashboardQuery.isLoading}
          color="blue"
          onClick={() => navigate('/users')}
        />
        <KPICard
          icon={Briefcase}
          label="Active Bookings"
          value={activeBookings.toLocaleString()}
          change={bookingsChange.change}
          isPositive={bookingsChange.isPositive}
          isLoading={dashboardQuery.isLoading}
          color="green"
          onClick={() => navigate('/bookings')}
        />
        <KPICard
          icon={DollarSign}
          label="Revenue (Today)"
          value={formatKES(revenueToday)}
          subValue={`Week: ${formatKES(revenueWeek)}`}
          change={revenueChange.change}
          isPositive={revenueChange.isPositive}
          isLoading={dashboardQuery.isLoading}
          color="primary"
          onClick={() => navigate('/analytics')}
        />
        <KPICard
          icon={DollarSign}
          label="Revenue (MTD)"
          value={formatKES(revenueMtd)}
          subValue={conversionRate ? `Conv: ${conversionRate}%` : undefined}
          change={revenueChange.change}
          isPositive={revenueChange.isPositive}
          isLoading={dashboardQuery.isLoading}
          color="primary"
          onClick={() => navigate('/analytics')}
        />
        <KPICard
          icon={Wallet}
          label="Wallet Balance"
          value={formatKES(walletBalance)}
          change={savingsChange.change}
          isPositive={savingsChange.isPositive}
          isLoading={dashboardQuery.isLoading}
          color="purple"
          onClick={() => navigate('/wallet')}
        />
        <KPICard
          icon={PiggyBank}
          label="Savings Balance"
          value={formatKES(savingsBalance)}
          change={savingsChange.change}
          isPositive={savingsChange.isPositive}
          isLoading={dashboardQuery.isLoading}
          color="amber"
          onClick={() => navigate('/savings')}
        />
      </div>

      {/* Revenue Chart + Booking Status Pie */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="card lg:col-span-2">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Revenue Trend</h3>
              <p className="text-secondary-500 dark:text-gray-400 text-sm">
                {revenuePeriod === 'today' ? 'Today' : revenuePeriod === '7d' ? 'Last 7 days' : revenuePeriod === '30d' ? 'Last 30 days' : 'Last 90 days'}
                {periodRevenue > 0 && ` - Total: ${formatKES(periodRevenue)}`}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 text-xs text-secondary-600 dark:text-gray-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showComparison}
                  onChange={(e) => setShowComparison(e.target.checked)}
                  className="rounded border-gray-300 text-primary-700 focus:ring-primary-500"
                />
                Compare
              </label>
              <div className="flex bg-gray-100 dark:bg-secondary-700 rounded-lg p-0.5">
                {(['today', '7d', '30d', '90d'] as const).map((p) => (
                  <button
                    key={p}
                    onClick={() => setRevenuePeriod(p)}
                    className={`px-3 py-1 rounded-md text-xs font-medium transition-all ${
                      revenuePeriod === p
                        ? 'bg-white dark:bg-secondary-600 text-secondary-900 dark:text-white shadow-sm'
                        : 'text-secondary-500 hover:text-secondary-700'
                    }`}
                  >
                    {p === 'today' ? 'Today' : p === '7d' ? '7D' : p === '30d' ? '30D' : '90D'}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {trendsQuery.isLoading ? (
            <SectionSpinner />
          ) : trendsQuery.isError ? (
            <EmptyChartState message="Failed to load revenue data" />
          ) : revenueChartData.length === 0 ? (
            <EmptyChartState message="No revenue data yet" />
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <AreaChart data={revenueChartData}>
                <defs>
                  <linearGradient id="colorRevDash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#0f766e" stopOpacity={0.8} />
                    <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="colorTargetDash" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}K` : v} label={{ value: 'KES', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#94a3b8' } }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(255,255,255,0.98)',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
                    padding: '8px 12px',
                  }}
                  formatter={(value: number) => [`KES ${value.toLocaleString()}`, undefined]}
                  labelStyle={{ fontWeight: 600, marginBottom: 4 }}
                />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ paddingTop: 12 }} />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0f766e"
                  fillOpacity={1}
                  fill="url(#colorRevDash)"
                  name="Revenue"
                />
                {showComparison && (
                  <Area
                    type="monotone"
                    dataKey="target"
                    stroke="#6366f1"
                    fillOpacity={1}
                    fill="url(#colorTargetDash)"
                    name="Previous Period"
                    strokeDasharray="5 5"
                  />
                )}
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Booking Status Distribution */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-4">
            Booking Status
          </h3>
          {bookingsQuery.isLoading ? (
            <SectionSpinner />
          ) : bookingStatusDist.length === 0 ? (
            <p className="text-secondary-500 dark:text-gray-400 text-sm text-center py-4">No booking data yet.</p>
          ) : (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie
                    data={bookingStatusDist}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {bookingStatusDist.map((_: any, index: number) => (
                      <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-2">
                {bookingStatusDist.map((entry: any, i: number) => (
                  <div key={entry.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                      />
                      <span className="text-secondary-700 dark:text-gray-300">{entry.name}</span>
                    </div>
                    <span className="font-semibold text-secondary-900 dark:text-white">{entry.value}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* User Growth + Top Destinations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* User Growth Chart */}
        <div className="card lg:col-span-2">
          <div className="mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">User Growth</h3>
            <p className="text-secondary-500 dark:text-gray-400 text-sm">New user registrations and active users over time</p>
          </div>
          {trendsQuery.isLoading ? (
            <SectionSpinner />
          ) : trendsQuery.isError ? (
            <EmptyChartState message="Failed to load user growth data" />
          ) : userGrowthData.length === 0 ? (
            <EmptyChartState message="No user growth data yet" />
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={userGrowthData} barGap={4}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} label={{ value: 'Users', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#94a3b8' } }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(255,255,255,0.98)',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
                    padding: '8px 12px',
                  }}
                  labelStyle={{ fontWeight: 600, marginBottom: 4 }}
                />
                <Legend iconType="circle" iconSize={8} wrapperStyle={{ paddingTop: 12 }} />
                <Bar dataKey="new_users" fill="#0f766e" radius={[6, 6, 0, 0]} name="New Users" />
                <Bar dataKey="active_users" fill="#14b8a6" radius={[6, 6, 0, 0]} name="Active Users" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Top Destinations */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Top Destinations
            </h3>
            <button
              onClick={() => navigate('/destinations')}
              className="text-primary-700 hover:text-primary-800 text-xs font-medium flex items-center gap-1"
            >
              View All <ArrowRight size={12} />
            </button>
          </div>
          {topDestsQuery.isLoading ? (
            <SectionSpinner />
          ) : topDests.length === 0 ? (
            <p className="text-secondary-500 dark:text-gray-400 text-sm text-center py-4">No destination data yet.</p>
          ) : (() => {
            const maxReviews = Math.max(...topDests.map((d: any) => d.review_count || d.bookings_count || 0), 1)
            return (
              <div className="space-y-3">
                {topDests.map((dest: any, i: number) => (
                  <div key={dest.id || i}>
                    <div className="flex justify-between mb-1">
                      <span className="text-sm font-medium text-secondary-700 dark:text-gray-300 flex items-center gap-1.5">
                        <MapPin size={12} className="text-primary-700" />
                        {dest.name}{dest.country ? `, ${dest.country}` : ''}
                      </span>
                      <span className="text-sm font-semibold text-primary-700">
                        {dest.review_count ?? dest.bookings_count ?? 0}
                      </span>
                    </div>
                    <div className="w-full bg-gray-200 dark:bg-secondary-700 rounded-full h-2">
                      <div
                        className="bg-primary-700 h-2 rounded-full transition-all"
                        style={{
                          width: `${((dest.review_count || dest.bookings_count || 0) / maxReviews) * 100}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>
      </div>

      {/* Booking Trends */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Booking Trends</h3>
            <p className="text-secondary-500 dark:text-gray-400 text-sm">By booking type over time</p>
          </div>
          <button
            onClick={() => navigate('/analytics')}
            className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1"
          >
            <BarChart3 size={16} />
            Full Analytics
          </button>
        </div>
        {trendsQuery.isLoading ? (
          <SectionSpinner />
        ) : trendsQuery.isError ? (
          <EmptyChartState message="Failed to load booking trend data" />
        ) : bookingTrendsData.length === 0 ? (
          <EmptyChartState message="No booking trend data yet" />
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={bookingTrendsData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis dataKey="week" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={{ stroke: '#e2e8f0' }} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} label={{ value: 'Bookings', angle: -90, position: 'insideLeft', style: { fontSize: 11, fill: '#94a3b8' } }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(255,255,255,0.98)',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 4px 6px -1px rgba(0,0,0,0.1)',
                  padding: '8px 12px',
                }}
                labelStyle={{ fontWeight: 600, marginBottom: 4 }}
              />
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ paddingTop: 12 }} />
              <Bar dataKey="hotel" stackId="a" fill="#0f766e" radius={[0, 0, 0, 0]} name="Hotel" />
              <Bar dataKey="flights" stackId="a" fill="#14b8a6" name="Flights" />
              <Bar dataKey="car" stackId="a" fill="#99f6e4" radius={[6, 6, 0, 0]} name="Car Rental" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Recent Bookings Table + Support Tickets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Bookings Table */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Recent Bookings</h3>
            <button
              onClick={() => navigate('/bookings')}
              className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1"
            >
              View All <ArrowRight size={16} />
            </button>
          </div>
          {bookingsQuery.isLoading ? (
            <SectionSpinner />
          ) : recentBookings.length === 0 ? (
            <p className="text-secondary-500 dark:text-gray-400 text-sm text-center py-4">No recent bookings found.</p>
          ) : (
            <div className="overflow-x-auto -mx-6">
              <table className="w-full">
                <thead className="border-b border-gray-200 dark:border-secondary-700">
                  <tr>
                    <th className="px-6 py-2 text-left text-xs font-semibold text-secondary-500 dark:text-gray-400 uppercase">
                      ID
                    </th>
                    <th className="px-6 py-2 text-left text-xs font-semibold text-secondary-500 dark:text-gray-400 uppercase">
                      Type
                    </th>
                    <th className="px-6 py-2 text-right text-xs font-semibold text-secondary-500 dark:text-gray-400 uppercase">
                      Amount
                    </th>
                    <th className="px-6 py-2 text-right text-xs font-semibold text-secondary-500 dark:text-gray-400 uppercase">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-secondary-700">
                  {recentBookings.slice(0, 10).map((booking: any) => (
                    <tr
                      key={booking.id}
                      className="hover:bg-gray-50 dark:hover:bg-secondary-700 cursor-pointer transition-all"
                      onClick={() => navigate(`/bookings/${booking.id}`)}
                    >
                      <td className="px-6 py-3">
                        <span className="font-mono text-xs text-primary-700 dark:text-primary-400">
                          {booking.id?.slice(0, 8)}...
                        </span>
                        <p className="text-xs text-secondary-400 dark:text-gray-500 mt-0.5">
                          {timeAgo(booking.created_at)}
                        </p>
                      </td>
                      <td className="px-6 py-3 text-sm text-secondary-700 dark:text-gray-300 capitalize">
                        {booking.booking_type || '-'}
                      </td>
                      <td className="px-6 py-3 text-right text-sm font-semibold text-secondary-900 dark:text-white">
                        KES {(booking.total_amount ?? 0).toLocaleString()}
                      </td>
                      <td className="px-6 py-3 text-right">
                        <span
                          className={`badge text-xs ${
                            booking.status === 'confirmed'
                              ? 'badge-success'
                              : booking.status === 'pending'
                                ? 'badge-warning'
                                : booking.status === 'completed'
                                  ? 'badge-success'
                                  : 'badge-danger'
                          }`}
                        >
                          {capitalize(booking.status ?? 'unknown')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Support Tickets Requiring Attention */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">
              Tickets Requiring Attention
            </h3>
            <button
              onClick={() => navigate('/support/tickets')}
              className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1"
            >
              View All <ArrowRight size={16} />
            </button>
          </div>
          {ticketsQuery.isLoading ? (
            <SectionSpinner />
          ) : supportTickets.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8">
              <CheckCircle size={32} className="text-green-500 mb-2" />
              <p className="text-secondary-500 dark:text-gray-400 text-sm">All caught up! No open tickets.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {supportTickets.map((ticket: any) => (
                <div
                  key={ticket.id}
                  className="flex items-start gap-3 p-3 hover:bg-gray-50 dark:hover:bg-secondary-700 rounded-lg transition-all cursor-pointer"
                  onClick={() => navigate(`/support/tickets/${ticket.id}`)}
                >
                  <div className="flex-shrink-0 mt-0.5">
                    {(ticket.priority ?? 'low') === 'high' ? (
                      <AlertCircle size={18} className="text-red-500" />
                    ) : (ticket.priority ?? 'low') === 'medium' ? (
                      <Clock size={18} className="text-amber-500" />
                    ) : (
                      <Activity size={18} className="text-blue-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-secondary-900 dark:text-white text-sm truncate">
                      {ticket.subject ?? ticket.title ?? ticket.issue ?? `Ticket #${ticket.id}`}
                    </p>
                    <p className="text-xs text-secondary-500 dark:text-gray-400 mt-0.5 truncate">
                      {ticket.user ?? ticket.user_email ?? `User ${ticket.user_id ?? ''}`}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span
                      className={`badge text-xs ${
                        (ticket.priority ?? 'low') === 'high'
                          ? 'badge-danger'
                          : (ticket.priority ?? 'low') === 'medium'
                            ? 'badge-warning'
                            : 'badge-info'
                      }`}
                    >
                      {capitalize(ticket.priority ?? 'low')}
                    </span>
                    <p className="text-xs text-secondary-400 dark:text-gray-500 mt-1">
                      {timeAgo(ticket.created_at ?? '')}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Customer Interactions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Contact Submissions */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Contact Submissions</h3>
            <button onClick={() => navigate('/interactions')} className="text-sm text-primary-700 hover:text-primary-800 font-medium">View All</button>
          </div>
          {(contactsQuery.data?.data?.items || []).length === 0 ? (
            <p className="text-sm text-secondary-500 py-4 text-center">No contact submissions yet</p>
          ) : (
            <div className="space-y-3">
              {(contactsQuery.data?.data?.items || []).slice(0, 4).map((c: any) => (
                <div key={c.id} className="flex items-start gap-3 p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                  <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center flex-shrink-0">
                    <span className="text-xs font-bold text-blue-600">{(c.name || '?').charAt(0).toUpperCase()}</span>
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-semibold text-sm text-secondary-900 dark:text-white truncate">{c.name}</p>
                      <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${c.status === 'new' ? 'bg-red-100 text-red-700' : c.status === 'replied' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{c.status}</span>
                    </div>
                    <p className="text-xs text-secondary-500 truncate">{c.subject} — {c.email}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Newsletter Subscribers */}
        <div className="card">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Newsletter Subscribers</h3>
            <button onClick={() => navigate('/interactions')} className="text-sm text-primary-700 hover:text-primary-800 font-medium">View All</button>
          </div>
          <div className="flex items-center gap-4 mb-4">
            <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg">
              <p className="text-2xl font-bold text-green-700">{(subsQuery.data?.data?.items || []).length}</p>
              <p className="text-xs text-green-600">Active</p>
            </div>
          </div>
          {(subsQuery.data?.data?.items || []).length === 0 ? (
            <p className="text-sm text-secondary-500 py-4 text-center">No subscribers yet</p>
          ) : (
            <div className="space-y-2">
              {(subsQuery.data?.data?.items || []).slice(0, 5).map((s: any) => (
                <div key={s.id} className="flex items-center justify-between py-2 border-b border-gray-100 dark:border-secondary-700 last:border-0">
                  <p className="text-sm text-secondary-700 dark:text-gray-300">{s.email}</p>
                  <p className="text-xs text-secondary-400">{s.source}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Activity Feed */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Recent Activity</h3>
          <span className="text-xs text-secondary-500">System-wide events</span>
        </div>
        <div className="space-y-3 max-h-64 overflow-y-auto">
          {(recentBookings || []).slice(0, 5).map((b: any, i: number) => (
            <div key={i} className="flex items-center gap-3 py-2 border-b border-gray-100 dark:border-secondary-700 last:border-0">
              <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900 flex items-center justify-center">
                <Briefcase size={14} className="text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-secondary-900 dark:text-white truncate">Booking #{(b.booking_reference || b.id || '').slice(0, 10)}</p>
                <p className="text-xs text-secondary-500">{b.booking_type} — {b.status}</p>
              </div>
              <p className="text-xs text-secondary-400">{timeAgo(b.created_at || '')}</p>
            </div>
          ))}
          {(supportTickets || []).slice(0, 3).map((t: any, i: number) => (
            <div key={`t-${i}`} className="flex items-center gap-3 py-2 border-b border-gray-100 dark:border-secondary-700 last:border-0">
              <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900 flex items-center justify-center">
                <AlertCircle size={14} className="text-red-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-secondary-900 dark:text-white truncate">{t.subject}</p>
                <p className="text-xs text-secondary-500">{t.priority} priority — {t.status}</p>
              </div>
              <p className="text-xs text-secondary-400">{timeAgo(t.created_at || '')}</p>
            </div>
          ))}
        </div>
      </div>

      {/* System Health Indicators */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Activity size={20} className="text-primary-700" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">System Health</h3>
          </div>
          <span className="text-xs text-secondary-500 dark:text-gray-400">
            Auto-refreshes every 60s
          </span>
        </div>
        {systemQuery.isLoading ? (
          <SectionSpinner />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            <HealthIndicator
              icon={Server}
              label="API Server"
              status={systemStatus.api_status === 'down' ? 'critical' : systemStatus.api_status === 'degraded' ? 'warning' : 'healthy'}
              detail={systemStatus.api_latency ? `${systemStatus.api_latency}ms latency` : 'Responding normally'}
            />
            <HealthIndicator
              icon={Database}
              label="Database"
              status={systemStatus.db_status === 'down' ? 'critical' : systemStatus.db_status === 'degraded' ? 'warning' : 'healthy'}
              detail={systemStatus.db_connections ? `${systemStatus.db_connections} connections` : 'Connected'}
            />
            <HealthIndicator
              icon={Cpu}
              label="CPU Usage"
              status={
                (systemStatus.cpu_usage ?? 0) > 90 ? 'critical' : (systemStatus.cpu_usage ?? 0) > 70 ? 'warning' : 'healthy'
              }
              detail={systemStatus.cpu_usage ? `${systemStatus.cpu_usage}% utilized` : 'Normal load'}
            />
            <HealthIndicator
              icon={Wifi}
              label="Payment Gateway"
              status={systemStatus.payment_gateway === 'down' ? 'critical' : systemStatus.payment_gateway === 'degraded' ? 'warning' : 'healthy'}
              detail={systemStatus.payment_success_rate ? `${systemStatus.payment_success_rate}% success` : 'All systems go'}
            />
          </div>
        )}
      </div>

      {/* AI Insights */}
      {aiInsights.length > 0 && (
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <Zap size={24} className="text-accent-500" />
              <h3 className="text-lg font-bold text-secondary-900 dark:text-white">AI Insights</h3>
            </div>
            <button
              onClick={() => navigate('/ai/insights')}
              className="text-primary-700 hover:text-primary-800 text-sm font-medium flex items-center gap-1"
            >
              View All <ArrowRight size={14} />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {aiInsights.slice(0, 4).map((insight: any, index: number) => (
              <div
                key={insight.id ?? index}
                className="p-4 border border-gray-200 dark:border-secondary-700 rounded-lg hover:shadow-md dark:hover:bg-secondary-700 transition-all"
              >
                <h4 className="font-semibold text-secondary-900 dark:text-white text-sm mb-2">
                  {insight.title}
                </h4>
                <p className="text-xs text-secondary-600 dark:text-gray-400 mb-4 line-clamp-2">
                  {insight.description}
                </p>
                <button className="text-xs font-medium text-primary-700 hover:text-primary-800 flex items-center gap-1">
                  {insight.action ?? 'View details'} <ArrowRight size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Zap size={20} className="text-accent-500" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Quick Actions</h3>
          </div>
          <span className="text-xs text-secondary-500 dark:text-gray-400">Common admin tasks</span>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <button
            onClick={() => navigate('/destinations/new')}
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 dark:border-secondary-700 hover:shadow-lg hover:border-primary-300 dark:hover:border-primary-700 transition-all group"
          >
            <div className="p-3 bg-blue-100 dark:bg-blue-900/30 rounded-lg group-hover:scale-110 transition-transform">
              <Globe size={20} className="text-blue-600" />
            </div>
            <span className="font-medium text-secondary-900 dark:text-white text-xs text-center">Add Destination</span>
          </button>
          <button
            onClick={() => navigate('/support/tickets')}
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 dark:border-secondary-700 hover:shadow-lg hover:border-primary-300 dark:hover:border-primary-700 transition-all group"
          >
            <div className="p-3 bg-red-100 dark:bg-red-900/30 rounded-lg group-hover:scale-110 transition-transform">
              <AlertCircle size={20} className="text-red-600" />
            </div>
            <span className="font-medium text-secondary-900 dark:text-white text-xs text-center">View Tickets</span>
          </button>
          <button
            onClick={() => navigate('/users')}
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 dark:border-secondary-700 hover:shadow-lg hover:border-primary-300 dark:hover:border-primary-700 transition-all group"
          >
            <div className="p-3 bg-amber-100 dark:bg-amber-900/30 rounded-lg group-hover:scale-110 transition-transform">
              <Users size={20} className="text-amber-600" />
            </div>
            <span className="font-medium text-secondary-900 dark:text-white text-xs text-center">Manage Users</span>
          </button>
          <button
            onClick={() => {
              const reportData = [
                { metric: 'Total Users', value: totalUsers, change: usersChange.change },
                { metric: 'Active Bookings', value: activeBookings, change: bookingsChange.change },
                { metric: 'Revenue MTD', value: revenueMtd, change: revenueChange.change },
                { metric: 'Savings Balance', value: savingsBalance, change: savingsChange.change },
                { metric: 'Wallet Balance', value: walletBalance, change: '' },
              ]
              const csv = ['Metric,Value,Change', ...reportData.map((r) => `${r.metric},${r.value},${r.change}`)].join('\n')
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `dashboard-report-${format(new Date(), 'yyyy-MM-dd')}.csv`
              a.click()
              URL.revokeObjectURL(url)
            }}
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 dark:border-secondary-700 hover:shadow-lg hover:border-primary-300 dark:hover:border-primary-700 transition-all group"
          >
            <div className="p-3 bg-purple-100 dark:bg-purple-900/30 rounded-lg group-hover:scale-110 transition-transform">
              <FileText size={20} className="text-purple-600" />
            </div>
            <span className="font-medium text-secondary-900 dark:text-white text-xs text-center">Export Reports</span>
          </button>
          <button
            onClick={() => navigate('/bookings')}
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 dark:border-secondary-700 hover:shadow-lg hover:border-primary-300 dark:hover:border-primary-700 transition-all group"
          >
            <div className="p-3 bg-green-100 dark:bg-green-900/30 rounded-lg group-hover:scale-110 transition-transform">
              <Plus size={20} className="text-green-600" />
            </div>
            <span className="font-medium text-secondary-900 dark:text-white text-xs text-center">Create Booking</span>
          </button>
          <button
            onClick={() => navigate('/analytics')}
            className="flex flex-col items-center gap-2 p-4 rounded-lg border border-gray-200 dark:border-secondary-700 hover:shadow-lg hover:border-primary-300 dark:hover:border-primary-700 transition-all group"
          >
            <div className="p-3 bg-primary-100 dark:bg-primary-900/30 rounded-lg group-hover:scale-110 transition-transform">
              <BarChart3 size={20} className="text-primary-600" />
            </div>
            <span className="font-medium text-secondary-900 dark:text-white text-xs text-center">Full Analytics</span>
          </button>
        </div>
      </div>

      {/* System Status (from /health endpoint) */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2">
            <Server size={20} className="text-primary-700" />
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">System Status</h3>
          </div>
          <div className="flex items-center gap-3">
            {healthQuery.isFetching && (
              <Loader2 size={14} className="animate-spin text-secondary-400" />
            )}
            <span className="text-xs text-secondary-500 dark:text-gray-400">Auto-refreshes every 60s</span>
          </div>
        </div>
        {healthQuery.isLoading ? (
          <SectionSpinner />
        ) : (
          <div className="space-y-4">
            {/* Overall status banner */}
            <div className={`flex items-center gap-3 p-4 rounded-lg ${
              healthData.status === 'healthy'
                ? 'bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800'
                : 'bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800'
            }`}>
              <div className={`w-3 h-3 rounded-full animate-pulse ${
                healthData.status === 'healthy' ? 'bg-green-500' : 'bg-red-500'
              }`} />
              <div className="flex-1">
                <p className={`text-sm font-semibold ${
                  healthData.status === 'healthy' ? 'text-green-700 dark:text-green-400' : 'text-red-700 dark:text-red-400'
                }`}>
                  Backend: {healthData.status === 'healthy' ? 'Healthy' : 'Degraded'}
                </p>
                <p className="text-xs text-secondary-500 dark:text-gray-400">
                  {healthData.service ?? 'travelsaver-v2'} v{healthData.version ?? '2.0.0'}
                </p>
              </div>
              {healthData.uptime_seconds != null && (
                <div className="text-right">
                  <p className="text-xs font-medium text-secondary-700 dark:text-gray-300">Uptime</p>
                  <p className="text-sm font-bold text-secondary-900 dark:text-white">
                    {formatUptime(healthData.uptime_seconds)}
                  </p>
                </div>
              )}
            </div>

            {/* Individual service checks */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Backend API */}
              <div className={`flex items-center gap-3 p-3 rounded-lg ${
                healthData.status === 'healthy'
                  ? 'bg-green-50 dark:bg-green-900/20'
                  : 'bg-red-50 dark:bg-red-900/20'
              }`}>
                <Server size={18} className={healthData.status === 'healthy' ? 'text-green-500' : 'text-red-500'} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">Backend API</p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">
                    {healthData.status === 'healthy' ? 'Responding normally' : 'Service degraded'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full animate-pulse ${
                    healthData.status === 'healthy' ? 'bg-green-500' : 'bg-red-500'
                  }`} />
                  <span className={`text-xs font-medium ${
                    healthData.status === 'healthy' ? 'text-green-500' : 'text-red-500'
                  }`}>
                    {healthData.status === 'healthy' ? 'Healthy' : 'Degraded'}
                  </span>
                </div>
              </div>

              {/* Database */}
              <div className={`flex items-center gap-3 p-3 rounded-lg ${
                healthData.checks?.database === 'ok'
                  ? 'bg-green-50 dark:bg-green-900/20'
                  : 'bg-red-50 dark:bg-red-900/20'
              }`}>
                <Database size={18} className={healthData.checks?.database === 'ok' ? 'text-green-500' : 'text-red-500'} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">Database</p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">
                    {healthData.checks?.database === 'ok' ? 'Connected & responding' : 'Connection error'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full animate-pulse ${
                    healthData.checks?.database === 'ok' ? 'bg-green-500' : 'bg-red-500'
                  }`} />
                  <span className={`text-xs font-medium ${
                    healthData.checks?.database === 'ok' ? 'text-green-500' : 'text-red-500'
                  }`}>
                    {healthData.checks?.database === 'ok' ? 'OK' : 'Error'}
                  </span>
                </div>
              </div>

              {/* Redis */}
              <div className={`flex items-center gap-3 p-3 rounded-lg ${
                healthData.checks?.redis === 'ok'
                  ? 'bg-green-50 dark:bg-green-900/20'
                  : 'bg-amber-50 dark:bg-amber-900/20'
              }`}>
                <Wifi size={18} className={healthData.checks?.redis === 'ok' ? 'text-green-500' : 'text-amber-500'} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-secondary-900 dark:text-white">Redis Cache</p>
                  <p className="text-xs text-secondary-500 dark:text-gray-400">
                    {healthData.checks?.redis === 'ok' ? 'Connected & caching' : 'Cache unavailable'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full animate-pulse ${
                    healthData.checks?.redis === 'ok' ? 'bg-green-500' : 'bg-amber-500'
                  }`} />
                  <span className={`text-xs font-medium ${
                    healthData.checks?.redis === 'ok' ? 'text-green-500' : 'text-amber-500'
                  }`}>
                    {healthData.checks?.redis === 'ok' ? 'OK' : 'Unavailable'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Utility                                                            */
/* ------------------------------------------------------------------ */

function formatUptime(seconds: number): string {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}m`
}

function extractArray(raw: any): any[] {
  if (Array.isArray(raw)) return raw
  if (raw?.items && Array.isArray(raw.items)) return raw.items
  if (raw?.data && Array.isArray(raw.data)) return raw.data
  return []
}

function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

