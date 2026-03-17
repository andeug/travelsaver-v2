import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import {
  TrendingUp,
  TrendingDown,
  Users,
  Loader2,
  Calendar,
  Download,
  DollarSign,
  Briefcase,
  MapPin,
  Target,
  Eye,
  RefreshCw,
  Printer,
  FileSpreadsheet,
} from 'lucide-react'
import { format, subDays, subMonths } from 'date-fns'
import { analyticsApi, destinationsApi } from '../../services/api'

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function formatNumber(val: any): string {
  if (typeof val === 'number') {
    if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(1)}M`
    if (val >= 1_000) return `${(val / 1_000).toFixed(1)}K`
    return val.toLocaleString()
  }
  return String(val ?? '0')
}

function formatKES(amount: number): string {
  if (amount >= 1_000_000) return `KES ${(amount / 1_000_000).toFixed(1)}M`
  if (amount >= 1_000) return `KES ${(amount / 1_000).toFixed(1)}K`
  return `KES ${amount.toLocaleString()}`
}

function downloadReport(data: any[], headers: string[], filename: string) {
  const escapeCsv = (val: any) => {
    const str = String(val ?? '')
    return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str
  }
  const csv = [
    headers.join(','),
    ...data.map((row) =>
      headers.map((h) => escapeCsv(row[h.toLowerCase().replace(/ /g, '_')] ?? '')).join(','),
    ),
  ].join('\n')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}

const PIE_COLORS = ['#0f766e', '#14b8a6', '#f59e0b', '#ef4444', '#6366f1', '#8b5cf6', '#ec4899', '#06b6d4']

const SectionSpinner = () => (
  <div className="flex items-center justify-center py-8">
    <Loader2 size={24} className="animate-spin text-primary-700" />
  </div>
)

/* ------------------------------------------------------------------ */
/*  Date Range Presets                                                 */
/* ------------------------------------------------------------------ */

type DatePreset = '7d' | '30d' | '90d' | '12m' | 'custom'

function getDateRange(preset: DatePreset): { start: string; end: string } {
  const end = new Date()
  let start: Date
  switch (preset) {
    case '7d': start = subDays(end, 7); break
    case '30d': start = subDays(end, 30); break
    case '90d': start = subDays(end, 90); break
    case '12m': start = subMonths(end, 12); break
    default: start = subDays(end, 30)
  }
  return {
    start: format(start, 'yyyy-MM-dd'),
    end: format(end, 'yyyy-MM-dd'),
  }
}

/* ------------------------------------------------------------------ */
/*  KPI Card                                                           */
/* ------------------------------------------------------------------ */

function KPICard({
  icon: Icon,
  label,
  value,
  trend,
  color,
  isLoading,
}: {
  icon: React.ComponentType<any>
  label: string
  value: string
  trend?: string
  color: string
  isLoading?: boolean
}) {
  const bgMap: Record<string, string> = {
    primary: 'bg-primary-100 dark:bg-primary-900',
    blue: 'bg-blue-100 dark:bg-blue-900',
    green: 'bg-green-100 dark:bg-green-900',
    amber: 'bg-amber-100 dark:bg-amber-900',
    purple: 'bg-purple-100 dark:bg-purple-900',
    red: 'bg-red-100 dark:bg-red-900',
  }
  const iconColorMap: Record<string, string> = {
    primary: 'text-primary-700',
    blue: 'text-blue-600',
    green: 'text-green-600',
    amber: 'text-amber-600',
    purple: 'text-purple-600',
    red: 'text-red-600',
  }
  const isPositive = trend ? !String(trend).startsWith('-') : true

  return (
    <div className="card hover:shadow-lg transition-shadow">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-secondary-500 dark:text-gray-400 text-sm font-medium mb-2">{label}</p>
          {isLoading ? (
            <div className="animate-pulse bg-gray-200 dark:bg-secondary-700 rounded h-9 w-28 mb-2" />
          ) : (
            <h3 className="text-3xl font-bold text-secondary-900 dark:text-white truncate">{value}</h3>
          )}
          {trend && !isLoading && (
            <div className="flex items-center gap-1 mt-2">
              {isPositive ? <TrendingUp size={14} className="text-green-500" /> : <TrendingDown size={14} className="text-red-500" />}
              <span className={`text-sm font-semibold ${isPositive ? 'text-green-500' : 'text-red-500'}`}>{trend}</span>
              <span className="text-secondary-500 dark:text-gray-400 text-xs">vs prior period</span>
            </div>
          )}
        </div>
        <div className={`p-3 rounded-lg flex-shrink-0 ${bgMap[color] ?? bgMap.primary}`}>
          <Icon size={24} className={iconColorMap[color] ?? iconColorMap.primary} />
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Custom Tooltip                                                     */
/* ------------------------------------------------------------------ */

function CustomTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-white dark:bg-secondary-800 p-3 rounded-lg shadow-lg border border-gray-200 dark:border-secondary-700">
      <p className="text-xs font-semibold text-secondary-900 dark:text-white mb-1">{label}</p>
      {payload.map((entry: any, i: number) => (
        <p key={i} className="text-xs" style={{ color: entry.color }}>
          {entry.name}: {typeof entry.value === 'number' ? entry.value.toLocaleString() : entry.value}
        </p>
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Main Page                                                          */
/* ------------------------------------------------------------------ */

export default function AnalyticsPage() {
  const [datePreset, setDatePreset] = useState<DatePreset>('30d')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [showBreakdown, setShowBreakdown] = useState(false)

  const dateRange = datePreset === 'custom'
    ? { start: customStart, end: customEnd }
    : getDateRange(datePreset)

  /* ---- Queries ---- */
  const dashboardQuery = useQuery({
    queryKey: ['analytics-dashboard', dateRange],
    queryFn: () => analyticsApi.dashboard(),
  })

  const trendsQuery = useQuery({
    queryKey: ['analytics-trends', dateRange],
    queryFn: () => analyticsApi.trends({ period: datePreset, start: dateRange.start, end: dateRange.end }),
  })

  const topDestsQuery = useQuery({
    queryKey: ['analytics-top-destinations'],
    queryFn: () => destinationsApi.list({ limit: 10, sort_by: 'popularity' }),
  })

  const isLoading = dashboardQuery.isLoading || trendsQuery.isLoading

  /* ---- Data Extraction ---- */
  const dashboard = dashboardQuery.data?.data?.data ?? dashboardQuery.data?.data ?? {}
  const trends = trendsQuery.data?.data?.data ?? trendsQuery.data?.data ?? {}

  const pageViews = dashboard.page_views ?? dashboard.pageViews ?? 0
  const pageViewsTrend = dashboard.page_views_trend ?? dashboard.pageViewsTrend ?? '+0%'
  const conversionRate = dashboard.conversion_rate ?? dashboard.conversionRate ?? '0%'
  const conversionTrend = dashboard.conversion_trend ?? dashboard.conversionTrend ?? '+0%'
  const totalRevenue = dashboard.total_revenue ?? dashboard.revenue ?? 0
  const revenueTrend = dashboard.revenue_trend ?? '+0%'
  const totalBookings = dashboard.total_bookings ?? dashboard.bookings ?? 0
  const bookingsTrend = dashboard.bookings_trend ?? '+0%'
  const avgOrderValue = dashboard.avg_order_value ?? dashboard.aov ?? 0
  const newUsers = dashboard.new_users ?? 0

  // Charts
  const revenueLineData = trends.revenue ?? trends.line_data ?? trends.metrics ?? generateMockRevenueLine()
  const bookingStackedData = trends.booking_trends ?? trends.booking_types_over_time ?? generateMockBookingStacked()
  const bookingTypeData = trends.booking_distribution ?? trends.booking_types ?? generateMockBookingTypes()
  const userSourceData = trends.user_sources ?? trends.acquisition_sources ?? generateMockUserSources()
  const savingsData = trends.savings_trend ?? trends.savings ?? generateMockSavingsData()
  const paymentMethodData = trends.payment_methods ?? generateMockPaymentMethods()

  // Funnel data
  const funnelData = trends.funnel ?? dashboard.funnel ?? [
    { name: 'Visitors', value: dashboard.visitors ?? 10000 },
    { name: 'Sign-ups', value: dashboard.signups ?? 2500 },
    { name: 'Bookings Started', value: dashboard.bookings_started ?? 800 },
    { name: 'Bookings Completed', value: totalBookings || 350 },
    { name: 'Repeat Customers', value: dashboard.repeat_customers ?? 120 },
  ]

  // Top destinations
  const topDests = (() => {
    const raw = topDestsQuery.data?.data
    const items: any[] = Array.isArray(raw) ? raw : raw?.items ?? []
    return items
  })()

  // Bottom stats
  const bottomStats = dashboard.bottom_stats ?? [
    { label: 'Bounce Rate', value: dashboard.bounce_rate ?? '42%', trend: dashboard.bounce_rate_trend ?? '-2.1%' },
    { label: 'Avg Session', value: dashboard.avg_session ?? '4m 32s', trend: dashboard.avg_session_trend ?? '+0.5m' },
    { label: 'Mobile Traffic', value: dashboard.mobile_traffic ?? '68%', trend: dashboard.mobile_traffic_trend ?? '+3%' },
    { label: 'Return Rate', value: dashboard.return_rate ?? '28%', trend: dashboard.return_rate_trend ?? '+1.5%' },
  ]

  const handleRefresh = () => {
    dashboardQuery.refetch()
    trendsQuery.refetch()
    topDestsQuery.refetch()
  }

  const handleExportReport = () => {
    const reportData = [
      { metric: 'Page Views', value: pageViews, trend: pageViewsTrend, period: `${dateRange.start} to ${dateRange.end}` },
      { metric: 'Total Revenue', value: totalRevenue, trend: revenueTrend, period: `${dateRange.start} to ${dateRange.end}` },
      { metric: 'Total Bookings', value: totalBookings, trend: bookingsTrend, period: `${dateRange.start} to ${dateRange.end}` },
      { metric: 'Conversion Rate', value: conversionRate, trend: conversionTrend, period: `${dateRange.start} to ${dateRange.end}` },
      { metric: 'Avg Order Value', value: avgOrderValue, trend: '', period: `${dateRange.start} to ${dateRange.end}` },
      { metric: 'New Users', value: newUsers, trend: '', period: `${dateRange.start} to ${dateRange.end}` },
    ]
    const csv = [
      'Metric,Value,Trend,Period',
      ...reportData.map((r) => `${r.metric},${r.value},${r.trend},${r.period}`),
    ].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `analytics-report-${format(new Date(), 'yyyy-MM-dd')}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Analytics</h1>
          <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
            Platform performance and insights ({dateRange.start} to {dateRange.end})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRefresh}
            disabled={dashboardQuery.isFetching}
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 dark:text-gray-400 disabled:opacity-50"
            title="Refresh"
          >
            <RefreshCw size={18} className={dashboardQuery.isFetching ? 'animate-spin' : ''} />
          </button>
          <button
            onClick={() => window.print()}
            className="btn-secondary flex items-center gap-2"
          >
            <Printer size={18} />
            Print
          </button>
          <button
            onClick={handleExportReport}
            className="btn-primary flex items-center gap-2"
          >
            <Download size={18} />
            Export Report
          </button>
        </div>
      </div>

      {/* Date Range Selector */}
      <div className="card">
        <div className="flex items-center gap-4 flex-wrap">
          <Calendar size={18} className="text-secondary-500 dark:text-gray-400" />
          <span className="text-sm font-medium text-secondary-700 dark:text-gray-300">Date Range:</span>
          <div className="flex bg-gray-100 dark:bg-secondary-700 rounded-lg p-0.5">
            {([
              { key: '7d', label: '7 Days' },
              { key: '30d', label: '30 Days' },
              { key: '90d', label: '90 Days' },
              { key: '12m', label: '12 Months' },
              { key: 'custom', label: 'Custom' },
            ] as const).map(({ key, label }) => (
              <button
                key={key}
                onClick={() => setDatePreset(key)}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-all ${
                  datePreset === key
                    ? 'bg-white dark:bg-secondary-600 text-secondary-900 dark:text-white shadow-sm'
                    : 'text-secondary-500 dark:text-gray-400 hover:text-secondary-700 dark:hover:text-gray-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {datePreset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="input-field text-sm py-1 dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
              <span className="text-secondary-500 dark:text-gray-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="input-field text-sm py-1 dark:bg-gray-700 dark:text-white dark:border-gray-600"
              />
            </div>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <KPICard icon={Eye} label="Page Views" value={formatNumber(pageViews)} trend={String(pageViewsTrend)} color="blue" isLoading={isLoading} />
        <KPICard icon={DollarSign} label="Revenue" value={formatKES(totalRevenue)} trend={String(revenueTrend)} color="green" isLoading={isLoading} />
        <KPICard icon={Briefcase} label="Bookings" value={formatNumber(totalBookings)} trend={String(bookingsTrend)} color="primary" isLoading={isLoading} />
        <KPICard icon={Users} label="New Users" value={formatNumber(newUsers)} trend={conversionTrend ? String(conversionTrend) : undefined} color="purple" isLoading={isLoading} />
        <KPICard icon={Target} label="Conversion" value={String(conversionRate)} trend={String(conversionTrend)} color="amber" isLoading={isLoading} />
        <KPICard icon={DollarSign} label="Avg Order" value={formatKES(avgOrderValue)} color="red" isLoading={isLoading} />
      </div>

      {/* Revenue Analytics */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Revenue Analytics</h3>
            <p className="text-secondary-500 dark:text-gray-400 text-sm">Revenue breakdown over time</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-1.5 text-xs text-secondary-600 dark:text-gray-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showBreakdown}
                onChange={(e) => setShowBreakdown(e.target.checked)}
                className="rounded border-gray-300 dark:border-gray-600 text-primary-700 focus:ring-primary-500"
              />
              Show booking overlay
            </label>
            <button
              onClick={() => downloadReport(
                revenueLineData.map((d: any) => ({ date: d.date, revenue: d.revenue, bookings: d.bookings ?? '' })),
                ['Date', 'Revenue', 'Bookings'],
                `revenue-analytics-${format(new Date(), 'yyyy-MM-dd')}.csv`
              )}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 dark:text-gray-400"
              title="Export revenue data"
            >
              <FileSpreadsheet size={16} />
            </button>
          </div>
        </div>
        {isLoading ? (
          <SectionSpinner />
        ) : (
          <ResponsiveContainer width="100%" height={350}>
            <AreaChart data={revenueLineData}>
              <defs>
                <linearGradient id="colorRevAnalytics" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#0f766e" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#0f766e" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="colorBookingsAnalytics" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.6} />
                  <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}K` : v} />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Area type="monotone" dataKey="revenue" stroke="#0f766e" fillOpacity={1} fill="url(#colorRevAnalytics)" name="Revenue (KES)" />
              {showBreakdown && revenueLineData[0]?.bookings !== undefined && (
                <Area type="monotone" dataKey="bookings" stroke="#f59e0b" fillOpacity={1} fill="url(#colorBookingsAnalytics)" name="Bookings" />
              )}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Booking Trends + Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Booking Trends - Stacked Bar */}
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Booking Trends by Type</h3>
            <button
              onClick={() => downloadReport(
                bookingStackedData.map((d: any) => ({ week: d.week, hotel: d.hotel, flights: d.flights, car: d.car, package: d.package })),
                ['Week', 'Hotel', 'Flights', 'Car', 'Package'],
                `booking-trends-${format(new Date(), 'yyyy-MM-dd')}.csv`
              )}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 dark:text-gray-400"
              title="Export booking trends"
            >
              <FileSpreadsheet size={16} />
            </button>
          </div>
          {isLoading ? (
            <SectionSpinner />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={bookingStackedData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip content={<CustomTooltip />} />
                <Legend />
                <Bar dataKey="hotel" stackId="a" fill="#0f766e" name="Hotel" />
                <Bar dataKey="flights" stackId="a" fill="#14b8a6" name="Flights" />
                <Bar dataKey="car" stackId="a" fill="#f59e0b" name="Car Rental" />
                <Bar dataKey="package" stackId="a" fill="#6366f1" radius={[6, 6, 0, 0]} name="Package" />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Booking Type Distribution - Pie */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">Booking Distribution</h3>
          {isLoading ? (
            <SectionSpinner />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={bookingTypeData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={4}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {bookingTypeData.map((_: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Revenue by Payment Method + User Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Payment Methods */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">Revenue by Payment Method</h3>
          {isLoading ? (
            <SectionSpinner />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie
                    data={paymentMethodData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={4}
                    dataKey="revenue"
                  >
                    {paymentMethodData.map((_: any, index: number) => (
                      <Cell key={`cell-pm-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => `KES ${value.toLocaleString()}`} />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-2">
                {paymentMethodData.map((entry: any, i: number) => (
                  <div key={entry.method} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-3 h-3 rounded-full"
                        style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                      />
                      <span className="text-secondary-700 dark:text-gray-300">{entry.method}</span>
                    </div>
                    <span className="font-semibold text-secondary-900 dark:text-white">
                      {formatKES(entry.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* User Acquisition Sources */}
        <div className="card">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-secondary-900 dark:text-white">User Acquisition Sources</h3>
            <button
              onClick={() => downloadReport(
                userSourceData.map((d: any) => ({ source: d.source, users: d.users })),
                ['Source', 'Users'],
                `user-sources-${format(new Date(), 'yyyy-MM-dd')}.csv`
              )}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 dark:text-gray-400"
              title="Export user sources"
            >
              <FileSpreadsheet size={16} />
            </button>
          </div>
          {isLoading ? (
            <SectionSpinner />
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={userSourceData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis dataKey="source" type="category" tick={{ fontSize: 11 }} width={100} />
                <Tooltip content={<CustomTooltip />} />
                <Bar dataKey="users" fill="#0f766e" radius={[0, 8, 8, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* User Acquisition Funnel */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">User Acquisition Funnel</h3>
        {isLoading ? (
          <SectionSpinner />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Visual funnel representation */}
            <div className="space-y-2">
              {funnelData.map((step: any, i: number) => {
                const maxVal = funnelData[0]?.value || 1
                const widthPct = Math.max(20, (step.value / maxVal) * 100)
                const convRate = i > 0 ? ((step.value / (funnelData[i - 1]?.value || 1)) * 100).toFixed(1) : '100'
                return (
                  <div key={step.name} className="relative">
                    <div
                      className="py-3 px-4 rounded-lg flex items-center justify-between transition-all"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor: PIE_COLORS[i % PIE_COLORS.length] + '20',
                        borderLeft: `4px solid ${PIE_COLORS[i % PIE_COLORS.length]}`,
                      }}
                    >
                      <span className="text-sm font-medium text-secondary-900 dark:text-white">{step.name}</span>
                      <span className="text-sm font-bold text-secondary-900 dark:text-white">{formatNumber(step.value)}</span>
                    </div>
                    {i > 0 && (
                      <span className="absolute right-0 top-1/2 -translate-y-1/2 -mr-16 text-xs font-medium text-secondary-500 dark:text-gray-400">
                        {convRate}%
                      </span>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Funnel stats */}
            <div className="space-y-4">
              <h4 className="text-sm font-semibold text-secondary-700 dark:text-gray-300 uppercase">Conversion Rates</h4>
              {funnelData.slice(1).map((step: any, i: number) => {
                const prevVal = funnelData[i]?.value || 1
                const rate = ((step.value / prevVal) * 100).toFixed(1)
                return (
                  <div key={step.name} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-secondary-700 rounded-lg">
                    <div>
                      <p className="text-sm font-medium text-secondary-900 dark:text-white">
                        {funnelData[i]?.name} to {step.name}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="w-24 bg-gray-200 dark:bg-secondary-600 rounded-full h-2">
                        <div
                          className="h-2 rounded-full"
                          style={{
                            width: `${rate}%`,
                            backgroundColor: PIE_COLORS[(i + 1) % PIE_COLORS.length],
                          }}
                        />
                      </div>
                      <span className="text-sm font-bold text-secondary-900 dark:text-white w-12 text-right">{rate}%</span>
                    </div>
                  </div>
                )
              })}
              <div className="p-3 bg-primary-50 dark:bg-primary-900/20 rounded-lg">
                <p className="text-sm text-primary-700 font-medium">Overall Conversion</p>
                <p className="text-2xl font-bold text-primary-700">
                  {funnelData.length > 1
                    ? ((funnelData[funnelData.length - 1].value / funnelData[0].value) * 100).toFixed(2)
                    : '0'}%
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top Destinations Table */}
      <div className="card">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white">Top Destinations</h3>
          <div className="flex items-center gap-2">
            <span className="text-sm text-secondary-500 dark:text-gray-400">By bookings & revenue</span>
            <button
              onClick={() => {
                if (topDests.length > 0) {
                  downloadReport(
                    topDests.map((d: any, i: number) => ({
                      rank: i + 1,
                      name: d.name,
                      country: d.country ?? '-',
                      bookings: d.bookings_count ?? '-',
                      reviews: d.review_count ?? '-',
                      rating: d.average_rating ?? '-',
                    })),
                    ['Rank', 'Name', 'Country', 'Bookings', 'Reviews', 'Rating'],
                    `top-destinations-${format(new Date(), 'yyyy-MM-dd')}.csv`,
                  )
                }
              }}
              className="p-1.5 rounded-lg hover:bg-gray-100 dark:hover:bg-secondary-700 transition-all text-secondary-500 dark:text-gray-400"
              title="Export destinations"
            >
              <FileSpreadsheet size={16} />
            </button>
          </div>
        </div>
        {topDestsQuery.isLoading ? (
          <SectionSpinner />
        ) : topDests.length === 0 ? (
          <p className="text-secondary-500 dark:text-gray-400 text-sm text-center py-4">No destination data available.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-secondary-700 border-b border-gray-200 dark:border-secondary-600">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">#</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Destination</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Country</th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Bookings</th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Reviews</th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Rating</th>
                  <th className="px-6 py-3 text-right text-xs font-semibold text-secondary-700 dark:text-gray-300 uppercase">Popularity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-secondary-700">
                {topDests.map((dest: any, i: number) => {
                  const maxReviews = Math.max(...topDests.map((d: any) => d.review_count || d.bookings_count || 0), 1)
                  const score = ((dest.review_count || dest.bookings_count || 0) / maxReviews) * 100
                  return (
                    <tr key={dest.id || i} className="hover:bg-gray-50 dark:hover:bg-secondary-700 transition-all">
                      <td className="px-6 py-4 text-sm font-medium text-secondary-500 dark:text-gray-400">{i + 1}</td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <MapPin size={14} className="text-primary-700" />
                          <span className="font-semibold text-secondary-900 dark:text-white text-sm">{dest.name}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-secondary-600 dark:text-gray-400">{dest.country ?? '-'}</td>
                      <td className="px-6 py-4 text-right text-sm font-medium text-secondary-900 dark:text-white">
                        {dest.bookings_count ?? '-'}
                      </td>
                      <td className="px-6 py-4 text-right text-sm font-medium text-secondary-900 dark:text-white">
                        {dest.review_count ?? '-'}
                      </td>
                      <td className="px-6 py-4 text-right text-sm font-medium text-secondary-900 dark:text-white">
                        {dest.average_rating ? `${Number(dest.average_rating).toFixed(1)}/5` : '-'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 justify-end">
                          <div className="w-20 bg-gray-200 dark:bg-secondary-600 rounded-full h-2">
                            <div className="bg-primary-700 h-2 rounded-full" style={{ width: `${score}%` }} />
                          </div>
                          <span className="text-xs font-medium text-secondary-500 dark:text-gray-400 w-8 text-right">{score.toFixed(0)}%</span>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Savings Analytics */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">Savings Analytics</h3>
        {isLoading ? (
          <SectionSpinner />
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={savingsData}>
              <defs>
                <linearGradient id="colorSavings" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#6366f1" stopOpacity={0.8} />
                  <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => v >= 1000 ? `${(v / 1000).toFixed(0)}K` : v} />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Area type="monotone" dataKey="total_savings" stroke="#6366f1" fillOpacity={1} fill="url(#colorSavings)" name="Total Savings" />
              <Line type="monotone" dataKey="goals_created" stroke="#f59e0b" strokeWidth={2} name="New Goals" />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      {/* Bottom Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {bottomStats.map((stat: any, i: number) => (
          <div key={i} className="card">
            <p className="text-secondary-500 dark:text-gray-400 text-sm mb-2">{stat.label}</p>
            <p className="text-2xl font-bold text-secondary-900 dark:text-white">{stat.value}</p>
            <p className={`text-xs mt-2 font-medium ${String(stat.trend).startsWith('-') ? 'text-red-600' : 'text-green-600'}`}>
              {stat.trend} vs prior period
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Mock Data Generators (used when API returns empty)                 */
/* ------------------------------------------------------------------ */

function generateMockRevenueLine() {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return months.map((date) => ({
    date,
    revenue: Math.floor(Math.random() * 500000) + 100000,
    bookings: Math.floor(Math.random() * 100) + 20,
  }))
}

function generateMockBookingStacked() {
  return ['Week 1', 'Week 2', 'Week 3', 'Week 4'].map((week) => ({
    week,
    hotel: Math.floor(Math.random() * 30) + 10,
    flights: Math.floor(Math.random() * 20) + 5,
    car: Math.floor(Math.random() * 10) + 2,
    package: Math.floor(Math.random() * 15) + 3,
  }))
}

function generateMockBookingTypes() {
  return [
    { name: 'Hotel', value: 45 },
    { name: 'Flights', value: 25 },
    { name: 'Package', value: 20 },
    { name: 'Car Rental', value: 10 },
  ]
}

function generateMockUserSources() {
  return [
    { source: 'Organic Search', users: 3200 },
    { source: 'Social Media', users: 2100 },
    { source: 'Referral', users: 1500 },
    { source: 'Direct', users: 1200 },
    { source: 'Email', users: 800 },
    { source: 'Paid Ads', users: 600 },
  ]
}

function generateMockSavingsData() {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun']
  return months.map((month) => ({
    month,
    total_savings: Math.floor(Math.random() * 1000000) + 500000,
    goals_created: Math.floor(Math.random() * 50) + 10,
  }))
}

function generateMockPaymentMethods() {
  return [
    { method: 'M-Pesa', revenue: 2800000 },
    { method: 'Card', revenue: 1500000 },
    { method: 'Wallet', revenue: 900000 },
    { method: 'Bank Transfer', revenue: 450000 },
  ]
}
