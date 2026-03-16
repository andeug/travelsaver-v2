import React from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { TrendingUp, Users, Zap, Loader2, AlertCircle } from 'lucide-react'
import { analyticsApi } from '../../services/api'

const defaultLineData = [
  { date: 'Day 1', users: 0, bookings: 0, revenue: 0 },
]

const defaultPieData = [
  { name: 'Hotel', value: 45, color: '#0f766e' },
  { name: 'Flight', value: 30, color: '#14b8a6' },
  { name: 'Car Rental', value: 15, color: '#99f6e4' },
  { name: 'Package', value: 10, color: '#5ee7d9' },
]

const defaultBarData = [
  { source: 'Direct', users: 0 },
]

const PIE_COLORS = ['#0f766e', '#14b8a6', '#99f6e4', '#5ee7d9', '#a7f3d0', '#6ee7b7']

export default function AnalyticsPage() {
  const {
    data: dashboardData,
    isLoading: dashboardLoading,
  } = useQuery({
    queryKey: ['analytics-dashboard'],
    queryFn: () => analyticsApi.dashboard(),
  })

  const {
    data: trendsData,
    isLoading: trendsLoading,
  } = useQuery({
    queryKey: ['analytics-trends'],
    queryFn: () => analyticsApi.trends(),
  })

  const isLoading = dashboardLoading || trendsLoading

  const dashboard = dashboardData?.data?.data ?? dashboardData?.data ?? {}
  const trends = trendsData?.data?.data ?? trendsData?.data ?? {}

  const lineData = trends?.line_data ?? trends?.metrics ?? trends?.trend_data ?? defaultLineData
  const bookingTypeData = trends?.booking_types ?? trends?.booking_distribution ?? defaultPieData
  const userSourceData = trends?.user_sources ?? trends?.acquisition_sources ?? defaultBarData

  const pageViews = dashboard?.page_views ?? dashboard?.pageViews ?? '0'
  const pageViewsTrend = dashboard?.page_views_trend ?? dashboard?.pageViewsTrend ?? '+0%'
  const conversionRate = dashboard?.conversion_rate ?? dashboard?.conversionRate ?? '0%'
  const conversionTrend = dashboard?.conversion_trend ?? dashboard?.conversionTrend ?? '+0%'
  const engagement = dashboard?.engagement ?? dashboard?.user_engagement ?? '0%'
  const engagementTrend = dashboard?.engagement_trend ?? dashboard?.engagementTrend ?? '+0%'

  const bottomStats = dashboard?.bottom_stats ?? [
    { label: 'Bounce Rate', value: dashboard?.bounce_rate ?? '0%', trend: dashboard?.bounce_rate_trend ?? '0%' },
    { label: 'Avg Session', value: dashboard?.avg_session ?? '0s', trend: dashboard?.avg_session_trend ?? '0s' },
    { label: 'Mobile Traffic', value: dashboard?.mobile_traffic ?? '0%', trend: dashboard?.mobile_traffic_trend ?? '0%' },
    { label: 'Desktop Traffic', value: dashboard?.desktop_traffic ?? '0%', trend: dashboard?.desktop_traffic_trend ?? '0%' },
  ]

  const formatNumber = (val: any) => {
    if (typeof val === 'number') {
      if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`
      if (val >= 1000) return `${(val / 1000).toFixed(1)}K`
      return val.toString()
    }
    return String(val)
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary-700" />
        <span className="ml-3 text-secondary-600 dark:text-gray-400">Loading analytics...</span>
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-secondary-900 dark:text-white">Analytics</h1>
        <p className="text-secondary-600 dark:text-gray-400 text-sm mt-1">
          Platform performance and user insights
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">Page Views</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {formatNumber(pageViews)}
              </h3>
              <p className={`text-xs mt-2 ${String(pageViewsTrend).startsWith('-') ? 'text-red-600' : 'text-green-600'}`}>
                {pageViewsTrend} from last week
              </p>
            </div>
            <div className="p-3 bg-blue-100 dark:bg-blue-900 rounded-lg">
              <TrendingUp size={24} className="text-blue-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">Conversion Rate</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {conversionRate}
              </h3>
              <p className={`text-xs mt-2 ${String(conversionTrend).startsWith('-') ? 'text-red-600' : 'text-green-600'}`}>
                {conversionTrend} from last week
              </p>
            </div>
            <div className="p-3 bg-green-100 dark:bg-green-900 rounded-lg">
              <Users size={24} className="text-green-600" />
            </div>
          </div>
        </div>

        <div className="card">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-secondary-500 text-sm font-medium mb-2">User Engagement</p>
              <h3 className="text-3xl font-bold text-secondary-900 dark:text-white">
                {engagement}
              </h3>
              <p className={`text-xs mt-2 ${String(engagementTrend).startsWith('-') ? 'text-red-600' : 'text-green-600'}`}>
                {engagementTrend} from last week
              </p>
            </div>
            <div className="p-3 bg-primary-100 dark:bg-primary-900 rounded-lg">
              <Zap size={24} className="text-primary-700" />
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Line Chart */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Key Metrics Trend
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={lineData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line
                type="monotone"
                dataKey="users"
                stroke="#0f766e"
                strokeWidth={2}
                name="Users"
              />
              <Line
                type="monotone"
                dataKey="bookings"
                stroke="#f59e0b"
                strokeWidth={2}
                name="Bookings"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Booking Types Pie */}
        <div className="card">
          <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
            Booking Distribution
          </h3>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={bookingTypeData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, value }) => `${name} ${value}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                {bookingTypeData.map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={entry.color || PIE_COLORS[index % PIE_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* User Acquisition */}
      <div className="card">
        <h3 className="text-lg font-bold text-secondary-900 dark:text-white mb-6">
          User Acquisition Sources
        </h3>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={userSourceData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="source" />
            <YAxis />
            <Tooltip />
            <Bar dataKey="users" fill="#0f766e" radius={[8, 8, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Bottom Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {bottomStats.map((stat: any, i: number) => (
          <div key={i} className="card">
            <p className="text-secondary-500 text-sm mb-2">{stat.label}</p>
            <p className="text-2xl font-bold text-secondary-900 dark:text-white">
              {stat.value}
            </p>
            <p className={`text-xs mt-2 ${String(stat.trend).startsWith('-') ? 'text-red-600' : 'text-green-600'}`}>
              {stat.trend}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
